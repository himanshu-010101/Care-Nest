import { z } from "zod";

const phoneSchema = z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit phone number");

const optionalPhoneSchema = z.string().trim().refine(
  (value) => value === "" || /^\d{10}$/.test(value),
  "Enter a 10-digit phone number",
);

const pincodeSchema = z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit PIN code");

export const userOnboardingSchema = z.object({
  // Profile info
  fullName: z.string().trim().min(2, "Enter your full name").max(100, "Name is too long"),
  phone: phoneSchema,
  altPhone: optionalPhoneSchema,
  gender: z.string().min(1, "Please select your gender"),
  dateOfBirth: z.string().optional(),
  preferredLanguage: z.string().min(1, "Preferred language is required"),
  emergencyName: z.string().trim().min(2, "Emergency contact name is required"),
  emergencyPhone: phoneSchema,

  // Address
  addressLine: z.string().trim().min(3, "Address is required"),
  landmark: z.string().trim().optional(),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: pincodeSchema,

  // Elder details
  elderName: z.string().trim().min(2, "Elder's full name is required"),
  elderAge: z.string().trim().regex(/^\d{1,3}$/, "Enter age in years").refine((value) => Number(value) >= 1 && Number(value) <= 120, "Age must be between 1 and 120"),
  elderGender: z.string().min(1, "Select elder's gender"),
  elderBloodGroup: z.string().optional(),
  elderMobility: z.string().min(1, "Select mobility level"),
  medicalConditions: z.string().optional(),
  allergies: z.string().optional(),
  doctorName: z.string().optional(),
  doctorPhone: optionalPhoneSchema,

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
}).superRefine((values, context) => {
  if (values.isBookingForElder && values.linkRegisteredElder) {
    const email = values.elderRegisteredEmail?.trim() || "";
    if (!z.email().safeParse(email).success) {
      context.addIssue({
        code: "custom",
        path: ["elderRegisteredEmail"],
        message: "Enter a valid registered email for the elder",
      });
    }
  }
});

export type UserOnboardingFormValues = z.infer<typeof userOnboardingSchema>;

export const careFamilyOnboardingSchema = z.object({
  // Personal profile
  fullName: z.string().trim().min(2, "Enter your full name").max(100, "Name is too long"),
  phone: phoneSchema,
  gender: z.string().min(1, "Please select gender"),
  dateOfBirth: z.string().optional(),
  languages: z.array(z.string()).min(1, "Select at least one language"),
  bio: z.string().trim().min(10, "Please provide a brief bio (at least 10 characters)").max(1000, "Bio must be 1,000 characters or less"),

  // Experience & Services
  experienceYears: z.string().trim().regex(/^\d{1,2}$/, "Enter experience in whole years").refine((value) => Number(value) <= 60, "Experience cannot exceed 60 years"),
  hourlyRate: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid hourly rate").refine((value) => Number(value) > 0 && Number(value) <= 100000, "Hourly rate must be between ₹1 and ₹100,000"),
  services: z.array(z.number()).min(1, "Select at least one service offered"),
  skills: z.array(z.string()).min(1, "Select at least one care skill"),

  // Location & Service Area
  addressLine: z.string().trim().min(3, "Address is required").max(250, "Address is too long"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: pincodeSchema,
  serviceRadiusKm: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid service radius").refine((value) => Number(value) > 0 && Number(value) <= 500, "Service radius must be between 1 and 500 km"),

  // Verification & Credentials
  policeVerified: z.boolean(),
  idProofNumber: z.string().optional(),
});

export type CareFamilyOnboardingFormValues = z.infer<typeof careFamilyOnboardingSchema>;
