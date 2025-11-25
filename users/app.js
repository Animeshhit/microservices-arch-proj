const express = require("express");
const cors = require("cors");
const loginRouter = require("./routes/login");
const registerRouter = require("./routes/register");
const profileRouter = require("./routes/profile");
const authMiddleware = require("./middlewares/authMiddleware");
const {
  validateLogin,
  validateRegister,
} = require("./validators/auth.validators");

const app = express();

app.use(
  cors({
    origin: "*",
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/login", validateLogin, loginRouter);
app.use("/register", validateRegister, registerRouter);
app.use("/profile", authMiddleware, profileRouter);

module.exports = app;
