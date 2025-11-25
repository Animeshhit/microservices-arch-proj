const express = require("express");
const app = express();

const PORT = process.env.PORT || 3004;

app.get("/", (re, res) => {
  res.json({ data: "Hello from posts microservice" });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
