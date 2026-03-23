const mongoose = require('mongoose');

const ExamResultSchema = new mongoose.Schema({
  examId: mongoose.Schema.Types.ObjectId,
  studentName: String,
  mark: Number
});

module.exports = mongoose.models.ExamResult || mongoose.model('ExamResult', ExamResultSchema);
