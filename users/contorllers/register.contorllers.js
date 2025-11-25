const UserModel = require("../models/users");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const { JWT_SECRET_KEY, SESSION } = require("../env");

const registerUser = async (req, res) => {
  try {
    const { email, password, cPassword } = req.body;
    if (!email || !password || !cPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const user = await UserModel.findOne({ email });
    if (user) {
      return res.status(400).json({ message: "Email already exists" });
    }

    if (password !== cPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync(password, salt);

    const newUser = new UserModel({ email, password: hashedPassword });
    await newUser.save();

    const token = jwt.sign({ id: newUser._id }, JWT_SECRET_KEY, {
      expiresIn: SESSION,
    });

    res.json({
      message: "User registered successfully",
      token,
      session: SESSION,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Internal server error" });
  }
};

module.exports = registerUser;
