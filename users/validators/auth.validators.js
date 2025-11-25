const { z } = require("zod");

const loginSchema = z.object({
  email: z.email({ message: "invalid email" }).min(5).max(255),
  password: z
    .string()
    .min(8, "password must be at least 8 characters")
    .max(16, "password must be at most 16 characters"),
});

const registerSchema = z.object({
  email: z.email({ message: "invalid email" }).min(5).max(255),
  password: z
    .string()
    .min(8, "password must be at least 8 characters")
    .max(16, "password must be at most 16 characters"),
  cPassword: z
    .string()
    .min(8, "password must be at least 8 characters")
    .max(16, "password must be at most 16 characters"),
});

const validateLogin = (req, res, next) => {
  const { email, password } = req.body;
  const validationResult = loginSchema.safeParse({ email, password });

  if (!validationResult.success) {
    return res.status(400).json({ message: validationResult.error.message });
  }

  next();
};

const validateRegister = (req, res, next) => {
  const { email, password, cPassword } = req.body;
  const validationResult = registerSchema.safeParse({
    email,
    password,
    cPassword,
  });

  if (!validationResult.success) {
    return res.status(400).json({ message: validationResult.error.message });
  }

  next();
};

module.exports = {
  validateLogin,
  validateRegister,
};
