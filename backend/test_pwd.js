const mongoose = require('mongoose');
const User = require('./models/User');

async function run() {
  await mongoose.connect('mongodb://127.0.0.1:27017/bhis');
  const user = await User.findOne();
  console.log('User found:', user.username);
  console.log('passwordHash present:', !!user.passwordHash);
  if(user.passwordHash) {
    const match = await user.comparePassword('admin123');
    console.log('Match admin123:', match);
  }
  process.exit(0);
}
run();
