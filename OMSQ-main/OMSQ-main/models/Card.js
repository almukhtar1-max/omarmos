const mongoose = require('mongoose');

const cardSchema = new mongoose.Schema({
  uid: { type: String, unique: true },
  name: { type: String, required: true }, // 🆕 اسم البطاقة
  balance: { type: Number, default: 0 },
});

module.exports = mongoose.model('Card', cardSchema);
