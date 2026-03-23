const mongoose = require('mongoose');

const ProgressSchema = new mongoose.Schema({
  studentId: { type: String },
  studentName: { type: String, required: true }, // removed `unique: true`
  teacherName: { type: String, required: true },
  dropdown1: { type: String, required: true },
  dropdown2: { type: String, required: true },
  dropdown3: { type: String, required: true },
  rating: { type: String, required: true },
  progress: { type: String, required: true },
  date: { type: Date, default: Date.now },
  role: { type: String, enum: ['teacher', 'admin'], required: true }
});

module.exports = mongoose.models.Progress || mongoose.model('Progress', ProgressSchema);
