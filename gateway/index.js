const express = require("express");
const expressProxy = require("express-http-proxy");
const app = express();
const PORT = process.env.PORT || 3000;

app.use("/comments", expressProxy("http://localhost:3001"));
app.use("/friends", expressProxy("http://localhost:3002"));
app.use("/likes", expressProxy("http://localhost:3003"));
app.use("/posts", expressProxy("http://localhost:3004"));
app.use("/users", expressProxy("http://localhost:3005"));

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
