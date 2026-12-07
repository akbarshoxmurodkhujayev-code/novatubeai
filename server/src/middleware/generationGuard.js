const running = new Set();

module.exports = function generationGuard(req, res, next) {
  const userId = String(req.user._id);
  if (running.has(userId)) {
    return res.set("Retry-After", "1").status(429).json({
      success: false, message: "Avvalgi AI so‘rovi hali tugamadi.", retryAfterSeconds: 1
    });
  }
  running.add(userId);
  const controller = new AbortController();
  res.locals.generationSignal = controller.signal;
  res.once("close", () => {
    running.delete(userId);
    if (!res.writableFinished) controller.abort();
  });
  next();
};
