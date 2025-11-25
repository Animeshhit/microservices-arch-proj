const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  profile: {
    bio: {
      type: String,
      default: "Hey There! i am using memogram",
    },
    location: {
      type: String,
      default: "Earth 🙂",
    },
    website: {
      type: String,
      default: null,
    },
    interests: [
      {
        type: String,
        default: "",
      },
    ],
    social: {
      facebook: {
        type: String,
        default: null,
      },
      twitter: {
        type: String,
        default: null,
      },
      instagram: {
        type: String,
        default: null,
      },
      linkedin: {
        type: String,
        default: null,
      },
    },
    avatar: {
      type: String,
      default: null,
    },
    coverPhoto: {
      type: String,
      default: null,
    },
  },

  name: {
    type: String,
    default: null,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  age: {
    type: Number,
    default: null,
    min: [18, "Age must be at least 18"],
    max: [120, "Are you Dean ?? 😂"],
  },
});

const User = mongoose.model("identity", userSchema);

module.exports = User;
