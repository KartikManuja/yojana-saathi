import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

// 1. Extend Express's Request type so TypeScript allows `req.userId`
export interface AuthRequest extends Request {
  userId?: string;
}

// 2. Shape of the data stored inside our JWT payload
interface JwtPayload {
  userId: string;
}

// 3. The actual middleware function
export const requireAuth = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  // Read the "Authorization" header: "Bearer eyJhbGciOiJIUzI1NiIs..."
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Access denied. No token provided." });
    return;
  }

  // Split "Bearer <token>" and grab just the <token> part
  const token = authHeader.split(" ")[1];

  try {
    const secret = process.env.JWT_SECRET as string;

    // Verify signature & expiration; throws an error if tampered or expired
    const decoded = jwt.verify(token, secret) as JwtPayload;

    // Attach the verified userId onto the request object for downstream routes
    req.userId = decoded.userId;

    // Pass control to the next function (our actual route handler)
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid or expired token." });
  }
};