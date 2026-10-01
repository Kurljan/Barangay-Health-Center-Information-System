const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/bhis').then(async () => {
  const User = require('./models/User');
  await User.updateOne({ username: 'admin' }, { $set: { email: 'maxismad63@gmail.com' } });
  console.log('Updated admin email');
  process.exit(0);
}).catch(console.error);
