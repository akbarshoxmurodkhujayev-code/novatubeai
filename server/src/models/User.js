
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Ism kiritilishi shart"],
      trim: true,
      minlength: 2,
      maxlength: 50
    },

    email: {
      type: String,
      required: [true, "Email kiritilishi shart"],
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: false,
      select: false
    },
    username: {
      type: String,
      lowercase: true,
      trim: true
    },
    googleId: {
      type: String,
      select: false
    },

    emailVerificationToken: {
      type: String,
      select: false
    },

    emailVerificationExpires: {
      type: Date,
      select: false
    },
    verificationResendAvailableAt: {
      type: Date,
      default: null,
      select: false
    },
    registrationStatusHash: {
      type: String,
      select: false
    },
    registrationStatusExpires: {
      type: Date,
      select: false
    },

    passwordResetToken: {
      type: String,
      select: false
    },
    passwordResetExpires: {
      type: Date,
      select: false
    },
    authVersion: {
      type: Number,
      default: 0,
      select: false
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user"
    },

    isEmailVerified: {
      type: Boolean,
      default: false
    },

    avatar: {
      type: String,
      default: ""
    },

    isActive: {
      type: Boolean,
      default: true
    },

    lastLogin: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

userSchema.index({ username: 1 }, { unique: true, sparse: true });
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

userSchema.index({ emailVerificationToken: 1 }, { sparse: true });
userSchema.index({ passwordResetToken: 1 }, { sparse: true });
userSchema.index({ registrationStatusHash: 1 }, { unique: true, sparse: true });
userSchema.index({ createdAt: -1, _id: -1 });

module.exports = mongoose.model("User", userSchema);
   