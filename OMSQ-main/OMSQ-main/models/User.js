const mongoose = require('mongoose');

// Import related models
const Announcement = require('./Announcement');
const Attendance = require('./Attendance');
const Note = require('./notes');
const Progress = require('./Progress');
const Student = require('./student');
const Payment = require('../models/Payment');

const UserSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: function () {
      return this.role !== 'student';
    },
    sparse: true,
  },
  name: { type: String, unique: true, required: true },
  role: { type: String, enum: ['admin', 'teacher', 'student'], required: true },
  password: {
    type: String,
    required: function () {
      return this.role !== 'student';
    },
  },
  className: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});

// Utility function to update related models
async function propagateNameChange(oldName, newName) {
  await Promise.all([
    Attendance.updateMany({ name: oldName }, { $set: { name: newName } }),
    Note.updateMany({ studentName: oldName }, { $set: { studentName: newName } }),
    Progress.updateMany({ studentName: oldName }, { $set: { studentName: newName } }),
    Payment.updateMany({ studentName: oldName }, { $set: { studentName: newName } }),
    Student.updateMany({ name: oldName }, { $set: { name: newName } }),
  ]);
}

// Hook for .save()
UserSchema.pre('save', async function (next) {
  if (!this.isModified('name')) return next();

  try {
    const existingUser = await this.constructor.findById(this._id);
    if (!existingUser) return next();

    const oldName = existingUser.name;
    const newName = this.name;

    if (oldName === newName) return next();

    await propagateNameChange(oldName, newName);
    next();
  } catch (err) {
    console.error('⚠️ Failed to update related models on name change:', err);
    next(err);
  }
});

// Hook for findOneAndUpdate()
UserSchema.pre('findOneAndUpdate', async function (next) {
  const update = this.getUpdate();
  if (!update || !update.name) return next();

  try {
    const docToUpdate = await this.model.findOne(this.getQuery());
    if (!docToUpdate) return next();

    const oldName = docToUpdate.name;
    const newName = update.name;

    if (oldName === newName) return next();

    await propagateNameChange(oldName, newName);
    next();
  } catch (err) {
    console.error('⚠️ Error updating related models on findOneAndUpdate:', err);
    next(err);
  }
});

// ID generators
UserSchema.statics.generateTeacherId = async function () {
  let id;
  do {
    id = 'tch' + Math.floor(1000 + Math.random() * 9000);
  } while (await this.findOne({ userId: id }));
  return id;
};

UserSchema.statics.generateStudentId = async function () {
  let id;
  do {
    id = 'std' + Math.floor(1000 + Math.random() * 9000);
  } while (await this.findOne({ userId: id }));
  return id;
};

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
