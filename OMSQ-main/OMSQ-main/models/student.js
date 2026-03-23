const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  name: String,
  userId: String,
  className: String,
  assignedTeacher: {
    type: String, // Changed from ObjectId to String
    default: null
  }
});

module.exports = mongoose.models.Student || mongoose.model('Student', studentSchema);
