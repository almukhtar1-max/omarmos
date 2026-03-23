const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail', // or 'hotmail', 'yahoo', etc.
  auth: {
    user: 'omsqweb2025@gmail.com',
    pass: 'psld yzew tlpi nqpx' // Use an App Password if using Gmail
  }
});

module.exports = transporter;
