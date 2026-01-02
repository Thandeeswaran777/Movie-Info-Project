const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  usermail: { type: String, required: true },
  userpass : { type: String, required: true },
  language: { type: String, required: false },
  status: { type: String, enum :['active', 'inactive'], default: 'active' }
});

module.exports = mongoose.model('User', userSchema);