export type UserRole = 'cliente' | 'empleado' | 'admin';
export type BloodType = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  bloodType: BloodType;
  eyeColor: string;
  vacationDaysPerYear: number;
  role: UserRole;
  points: number;
  walletBalance: number;
  avatarUrl?: string;
  createdAt?: string;
}

export interface PointsRedemption {
  id: string;
  userId: string;
  rewardName: string;
  pointsSpent: number;
  redeemedAt: string;
  status?: 'active' | 'used' | 'refunded';
}

export interface MovieReview {
  id: string;
  movieId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  userRole: UserRole;
  action: string;
  details?: string;
  timestamp: string;
}
