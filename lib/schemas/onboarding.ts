import { z } from "zod";

export const userOnboardingSchema = z.object({
  // Profile info
  fullName: z.string().trim().min(2, "Full name is required"),
  phone: z.string().trim().min(7, "Valid phone number is required"),
  altPhone: z.string().trim().optional(),
  gender: z.string().min(1, "Please select your gender"),
  dateOfBirth: z.string().optional(),
  preferredLanguage: z.string().min(1, "Preferred language is required"),
  emergencyName: z.string().trim().min(2, "Emergency contact name is required"),
  emergencyPhone: z.string().trim().min(7, "Emergency contact number is required"),

  // Address
  addressLine: z.string().trim().min(3, "Address is required"),
  landmark: z.string().trim().optional(),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: z.string().trim().min(4, "Valid postal code is required"),

  // Elder details
  elderName: z.string().trim().min(2, "Elder's full name is required"),
  elderAge: z.string().trim().min(1, "Elder's age is required"),
  elderGender: z.string().min(1, "Select elder's gender"),
  elderBloodGroup: z.string().optional(),
  elderMobility: z.string().min(1, "Select mobility level"),
  medicalConditions: z.string().optional(),
  allergies: z.string().optional(),
  doctorName: z.string().optional(),
  doctorPhone: z.string().optional(),

  // Household & Access
  hasLift: z.boolean(),
  hasCCTV: z.boolean(),
  hasPets: z.boolean(),
  accessInstructions: z.string().optional(),

  // Elder Profile Linkage (Booking for parent/elder)
  isBookingForElder: z.boolean().default(true),
  linkRegisteredElder: z.boolean().default(false),
  elderRegisteredEmail: z.string().trim().optional(),
  linkedElderProfileId: z.string().optional(),
});

export type UserOnboardingFormValues = z.infer<typeof userOnboardingSchema>;

export const careFamilyOnboardingSchema = z.object({
  // Personal profile
  fullName: z.string().trim().min(2, "Full name is required"),
  phone: z.string().trim().min(7, "Valid phone number is required"),
  gender: z.string().min(1, "Please select gender"),
  dateOfBirth: z.string().optional(),
  languages: z.array(z.string()).min(1, "Select at least one language"),
  bio: z.string().trim().min(10, "Please provide a brief bio (at least 10 characters)"),

  // Experience & Services
  experienceYears: z.string().trim().min(1, "Experience is required"),
  hourlyRate: z.string().trim().min(1, "Hourly rate is required"),
  services: z.array(z.number()).min(1, "Select at least one service offered"),
  skills: z.array(z.string()).min(1, "Select at least one care skill"),

  // Location & Service Area
  addressLine: z.string().trim().min(3, "Address is required"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: z.string().trim().min(4, "Valid postal code is required"),
  serviceRadiusKm: z.string().min(1, "Service radius is required"),

  // Verification & Credentials
  policeVerified: z.boolean(),
  idProofNumber: z.string().optional(),
});

export type CareFamilyOnboardingFormValues = z.infer<typeof careFamilyOnboardingSchema>;
