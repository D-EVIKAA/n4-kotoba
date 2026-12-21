function errorHandler(err, req, res, next) {
  console.error('[API Error]', err);

  if (res.headersSent) {
    return next(err);
  }

  // Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      message: 'Uploaded file is too large. Maximum allowed size is 5 MB.',
    });
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: errors[0] || 'Validation failed.',
      errors,
    });
  }

  // MongoDB duplicate key
  if (err.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    return res.status(409).json({
      success: false,
      message: `Duplicate entry detected${keys.length ? ` (${keys.join(', ')})` : ''}.`,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}

module.exports = { errorHandler, notFoundHandler };
