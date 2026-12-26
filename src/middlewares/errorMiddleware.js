export const notFoundHandler = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.originalUrl}` });
};

export const errorHandler = (err, req, res, next) => {
  console.error("API Error:", err);
  const status = err.statusCode || 500;
  res.status(status).json({
    message: err.message || "Internal server error.",
  });
};