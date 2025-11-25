const app = require("./app");
const { PORT } = require("./env");

const connectDB = require("./db/db");

connectDB((status) => {
  if (status) {
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  }
});
