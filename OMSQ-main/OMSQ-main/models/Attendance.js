const mongoose = require('mongoose');

const AttendanceSchema = new mongoose.Schema({
    userId: { type: String },
    name: { type: String, required: true },
    role: { type: String, enum: ['teacher', 'student'], required: true },
    status: { 
        type: String, 
        enum: ['present', 'late', 'absent', 'excused'],
        default: 'present'
    },
    date: { type: Date, default: Date.now }
});

// التصدير الصحيح
module.exports = mongoose.models.Attendance || mongoose.model('Attendance', AttendanceSchema);
