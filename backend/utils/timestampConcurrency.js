'use strict';
const mongoose = require('mongoose');

const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Mongoose plugin adding Timestamp-Based Concurrency Control fields
 * (readTS, writeTS, activeEditor) to any schema.
 */
function timestampConcurrencyPlugin(schema) {
  schema.add({
    readTS:  { type: Date, default: null },
    writeTS: { type: Date, default: Date.now },
    activeEditor: {
      userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      username:  { type: String, default: '' },
      name:      { type: String, default: '' },
      sessionTS: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
    },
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
        activeEditor: {
          userId: user._id,
          username: user.username || '',
          name: user.name || user.username || '',
          sessionTS,
          expiresAt,
        },
      },
    },
    { new: true }
  ).select('readTS writeTS updatedAt activeEditor').lean();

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
        activeEditor: { userId: null, username: '', name: '', sessionTS: null, expiresAt: null },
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

async function commitWriteTimestamp(Model, id) {
  if (!id) return;
  await Model.updateOne(
    { _id: id },
    {
      $set: {
        writeTS: new Date(),
        activeEditor: { userId: null, username: '', name: '', sessionTS: null, expiresAt: null },
      },
    }
  ).catch(() => {});
}

module.exports = {
  timestampConcurrencyPlugin,
  acquireReadSession,
  releaseReadSession,
  assertTimestampWriteAllowed,
  commitWriteTimestamp,
};
