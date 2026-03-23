const mongoose = require('mongoose');

const notesSchema = new mongoose.Schema({
    studentId: { type: String },
    studentName: { type: String, required: true },
    teacherName: { type: String, required: true },
    notes: { type: String, required: true },
    date: { type: Date, default: Date.now },
    role: { type: String, enum: ['teacher', 'admin'], required: true }
});

module.exports = mongoose.models.Notes || mongoose.model('Notes', notesSchema);