const mongoose = require("mongoose");
const { DB_URL } = require("../env");

const connectDB = async (cb) => {
  try {
    await mongoose.connect(DB_URL);
    console.log("MongoDB connected");
    cb(true);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
    cb(false);
  }
};

module.exports = connectDB;
