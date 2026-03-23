const mongoose = require('mongoose');

const ExamSchema = new mongoose.Schema({
  name: String,
  totalMark: Number,
  date: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Exam || mongoose.model('Exam', ExamSchema);
