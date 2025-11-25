const dotenv = require("dotenv");
dotenv.config();

const PORT = process.env.PORT || 3005;
const DB_URL = process.env.USER_DB_URL || "";
const JWT_SECRET_KEY = process.env.JWTSECRET || "";
const SESSION = process.env.SESSSION || "";

module.exports = {
  PORT,
  DB_URL,
  JWT_SECRET_KEY,
  SESSION,
};
