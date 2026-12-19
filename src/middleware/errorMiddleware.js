export const errorHandler = (err, req, res, next) => {
  const isProduction = process.env.NODE_ENV === "production";
  
  // Log the stack trace internally for developers
  console.error("❌ Error:", err.message);
  if (!isProduction) console.error(err.stack);

  const uploadStatus = err.code === "LIMIT_FILE_SIZE" ? 413 : err.name === "MulterError" ? 400 : null;
  const statusCode = err.status || err.statusCode || uploadStatus || (res.statusCode !== 200 ? res.statusCode : 500);
  
  res.status(statusCode).json({
    message: isProduction && statusCode >= 500 ? "Internal Server Error" : err.message,
    stack: isProduction ? null : err.stack,
  });
};
