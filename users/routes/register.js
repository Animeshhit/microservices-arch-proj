const router = require("express").Router();
const registerUser = require("../contorllers/register.contorllers");

router.post("/", registerUser);

module.exports = router;
