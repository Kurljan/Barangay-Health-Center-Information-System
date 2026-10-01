const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/bhis').then(async () => {
  const User = require('./models/User');
  // Update all users who don't have an email field to have an empty string
  const result = await User.updateMany(
    { email: { $exists: false } },
    { $set: { email: '' } }
  );
  console.log(`Updated ${result.modifiedCount} users to include the email field.`);
  process.exit(0);
}).catch(console.error);
