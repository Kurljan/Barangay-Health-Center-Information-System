'use strict';
const mongoose = require('mongoose');

const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes

function isLockOnlyUpdate(updateObj) {
  if (!updateObj || typeof updateObj !== 'object') return false;
  const setObj = updateObj.$set || updateObj;
  const keys = Object.keys(setObj).filter((k) => !k.startsWith('$'));
  if (keys.length === 0) return false;
  return keys.every((k) => k === 'readTS' || k === 'orderedAt' || k === 'user' || k === 'activeEditor' || k.startsWith('activeEditor.'));
}

/**
 * Mongoose plugin adding Timestamp-Based Concurrency Control fields
 * (readTS, writeTS, orderedAt, user, activeEditor) and automatic lifecycle hooks to any schema.
 */
function timestampConcurrencyPlugin(schema) {
  schema.add({
    readTS:    { type: Date, default: Date.now },
    writeTS:   { type: Date, default: Date.now },
    orderedAt: { type: Date, default: Date.now },
    user:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    activeEditor: {
      userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      username:  { type: String, default: '' },
      name:      { type: String, default: '' },
      sessionTS: { type: Date, default: null },
      orderedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
    },
  });

  // Instance helper methods for orderAt() and user()
  schema.methods.orderAt = function (ts = new Date()) {
    this.orderedAt = ts instanceof Date ? ts : new Date(ts);
    return this;
  };

  schema.methods.setConcurrencyUser = function (u) {
    const uid = u && (u._id || u.id) ? (u._id || u.id) : (mongoose.Types.ObjectId.isValid(String(u || '')) ? u : null);
    if (uid) this.user = uid;
    return this;
  };

  // Update writeTS, orderedAt, and user on every .save() (without altering activeEditor)
  schema.pre('save', function (next) {
    const now = new Date();
    if (this.isNew || this.isModified()) {
      const modPaths = this.modifiedPaths ? this.modifiedPaths() : [];
      const isOnlyLockOrRead =
        !this.isNew &&
        modPaths.length > 0 &&
        modPaths.every((p) => p === 'readTS' || p === 'activeEditor' || p.startsWith('activeEditor.'));
      if (!isOnlyLockOrRead) {
        this.writeTS = now;
        this.orderedAt = this.orderedAt || now;
      }
    }
    if (!this.readTS) {
      this.readTS = now;
    }
    if (!this.orderedAt) {
      this.orderedAt = this.writeTS || this.createdAt || now;
    }
    if (!this.user) {
      this.user =
        this.createdById ||
        this.recordedById ||
        this.administeredById ||
        this.givenById ||
        (this.activeEditor && this.activeEditor.userId) ||
        null;
    }
    next();
  });

  // Update writeTS & orderedAt on .updateOne(), .findOneAndUpdate(), .updateMany() without touching activeEditor
  const updateHooks = ['updateOne', 'findOneAndUpdate', 'updateMany'];
  updateHooks.forEach((hookName) => {
    schema.pre(hookName, function (next) {
      const update = this.getUpdate();
      if (!update) return next();
      if (isLockOnlyUpdate(update)) return next();

      const now = new Date();
      if (!update.$set) {
        update.$set = {};
      }
      if (!update.$set.writeTS) {
        update.$set.writeTS = now;
      }
      if (!update.$set.orderedAt) {
        update.$set.orderedAt = now;
      }
      const inferredUser =
        update.$set.user ||
        update.$set.createdById ||
        update.$set.recordedById ||
        update.$set.administeredById ||
        update.$set.givenById ||
        update.createdById ||
        update.recordedById ||
        update.administeredById ||
        null;
      if (inferredUser && !update.$set.user) {
        update.$set.user = inferredUser;
      }
      if (update.$setOnInsert) {
        delete update.$setOnInsert.writeTS;
        delete update.$setOnInsert.orderedAt;
      }
      next();
    });
  });

  // Update readTS when documents are read via find / findOne / findById
  schema.post('find', function (docs) {
    if (!Array.isArray(docs) || docs.length === 0) return;
    const now = new Date();
    const idsToTouch = [];
    for (const d of docs) {
      if (d && d._id) {
        if (!d.readTS) {
          d.readTS = now;
          idsToTouch.push(d._id);
        }
        if (!d.orderedAt) {
          d.orderedAt = d.writeTS || d.updatedAt || d.createdAt || now;
        }
      }
    }
    if (idsToTouch.length > 0 && this.model && this.model.collection) {
      this.model.collection
        .updateMany({ _id: { $in: idsToTouch } }, { $set: { readTS: now } })
        .catch(() => {});
    }
  });

  schema.post('findOne', function (doc) {
    if (!doc || !doc._id) return;
    const now = new Date();
    doc.readTS = now;
    if (!doc.orderedAt) {
      doc.orderedAt = doc.writeTS || doc.updatedAt || doc.createdAt || now;
    }
    if (this.model && this.model.collection) {
      this.model.collection
        .updateOne({ _id: doc._id }, { $set: { readTS: now } })
        .catch(() => {});
    }
  });
}

function isLockActiveForOther(doc, user) {
  const ed = doc && doc.activeEditor;
  if (!ed || !ed.userId || !ed.expiresAt) return false;
  if (new Date(ed.expiresAt).getTime() <= Date.now()) return false;
  return String(ed.userId) !== String(user?._id || user?.id || '');
}

async function acquireReadSession(Model, id, user) {
  const doc = await Model.findById(id).select('readTS writeTS updatedAt activeEditor').lean();
  if (!doc) return { notFound: true };

  if (isLockActiveForOther(doc, user)) {
    return {
      acquired: false,
      conflict: true,
      activeEditor: doc.activeEditor,
      writeTS: doc.writeTS || doc.updatedAt || null,
      message: `${doc.activeEditor.name || doc.activeEditor.username} opened this record first and currently holds edit rights.`,
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + LOCK_TTL_MS);
  const existingSameUser =
    doc.activeEditor &&
    doc.activeEditor.userId &&
    String(doc.activeEditor.userId) === String(user._id) &&
    doc.activeEditor.expiresAt &&
    new Date(doc.activeEditor.expiresAt).getTime() > now.getTime();

  const sessionTS = existingSameUser && doc.activeEditor.sessionTS ? doc.activeEditor.sessionTS : now;

  // Atomic FIFO claim: only succeed if no active lock or same user or expired
  const updated = await Model.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { 'activeEditor.userId': null },
        { 'activeEditor.userId': { $exists: false } },
        { 'activeEditor.expiresAt': { $lte: now } },
        { 'activeEditor.userId': user._id },
      ],
    },
    {
      $set: {
        readTS: sessionTS,
        orderedAt: sessionTS,
        ...(user && user._id ? { user: user._id } : {}),
        activeEditor: {
          userId: user._id,
          username: user.username || '',
          name: user.name || user.username || '',
          sessionTS,
          orderedAt: sessionTS,
          expiresAt,
        },
      },
    },
    { new: true }
  ).select('readTS writeTS orderedAt user updatedAt activeEditor').lean();

  if (!updated) {
    const latest = await Model.findById(id).select('writeTS updatedAt activeEditor').lean();
    return {
      acquired: false,
      conflict: true,
      activeEditor: latest?.activeEditor || null,
      writeTS: latest?.writeTS || latest?.updatedAt || null,
      message: `${latest?.activeEditor?.name || latest?.activeEditor?.username || 'Another user'} opened this record first and currently holds edit rights.`,
    };
  }

  return {
    acquired: true,
    sessionTS: updated.activeEditor.sessionTS,
    orderedAt: updated.orderedAt || updated.activeEditor.orderedAt || updated.activeEditor.sessionTS,
    user: updated.user || user._id || null,
    writeTS: updated.writeTS || updated.updatedAt || null,
    activeEditor: updated.activeEditor,
  };
}

async function releaseReadSession(Model, id, user) {
  if (!id || !user?._id) return;
  await Model.updateOne(
    { _id: id, 'activeEditor.userId': user._id },
    {
      $set: {
        activeEditor: { userId: null, username: '', name: '', sessionTS: null, orderedAt: null, expiresAt: null },
      },
    }
  ).catch(() => {});
}

async function assertTimestampWriteAllowed(Model, id, user, expectedWriteTS = null) {
  const doc = await Model.findById(id).select('readTS writeTS updatedAt activeEditor').lean();
  if (!doc) return null;

  if (isLockActiveForOther(doc, user)) {
    const err = new Error(
      `FIFO Timestamp Conflict: ${doc.activeEditor.name || doc.activeEditor.username} viewed this record first and currently holds edit rights.`
    );
    err.status = 409;
    throw err;
  }

  if (expectedWriteTS) {
    const currentWriteMs = new Date(doc.writeTS || doc.updatedAt || 0).getTime();
    const expectedMs = new Date(expectedWriteTS).getTime();
    if (!isNaN(currentWriteMs) && !isNaN(expectedMs) && currentWriteMs > expectedMs) {
      const err = new Error(
        'Lost-Update Prevented: This record was already updated by another user. Please refresh to load the latest data.'
      );
      err.status = 409;
      throw err;
    }
  }
  return doc;
}

async function commitWriteTimestamp(Model, id, user = null) {
  if (!id) return;
  const now = new Date();
  const userId = user && (user._id || user.id) ? (user._id || user.id) : (mongoose.Types.ObjectId.isValid(String(user || '')) ? user : null);
  const setPayload = {
    writeTS: now,
    orderedAt: now,
    activeEditor: { userId: null, username: '', name: '', sessionTS: null, orderedAt: null, expiresAt: null },
  };
  if (userId) {
    setPayload.user = userId;
  }
  await Model.updateOne(
    { _id: id },
    { $set: setPayload }
  ).catch(() => {});
}

function orderAt(docOrDate = new Date()) {
  if (docOrDate && typeof docOrDate === 'object' && !(docOrDate instanceof Date)) {
    const ts = new Date();
    docOrDate.orderedAt = ts;
    return docOrDate;
  }
  return docOrDate instanceof Date ? docOrDate : new Date(docOrDate);
}

function concurrencyUser(userOrId) {
  if (!userOrId) return null;
  if (typeof userOrId === 'object' && (userOrId._id || userOrId.id)) {
    return userOrId._id || userOrId.id;
  }
  return mongoose.Types.ObjectId.isValid(String(userOrId)) ? new mongoose.Types.ObjectId(String(userOrId)) : null;
}

module.exports = {
  timestampConcurrencyPlugin,
  acquireReadSession,
  releaseReadSession,
  assertTimestampWriteAllowed,
  commitWriteTimestamp,
  orderAt,
  user: concurrencyUser,
};
