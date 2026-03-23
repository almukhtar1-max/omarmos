const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  studentId: { type: String },
  studentName: { type: String, required: true },
  className: { type: String },
  status: { 
    type: String, 
    enum: ['paid', 'not_paid'], 
    default: 'not_paid' 
  },
  date: { type: Date, default: Date.now }
});

module.exports = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
