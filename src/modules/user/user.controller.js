import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { profile, updatePassword, updateProfileDetails } from "./user.service.js";
import User from "./user.model.js";
import { upload } from "../../services/multer.service.js";

const getUploadedFilePath = (file) => file.path.replace(/\\/g, "/");

const deleteImageFromDisk = async (imagePath) => {
  if (!imagePath) return;

  const normalizedPath = imagePath.replace(/\\/g, "/").replace(/^\/+/, "");

  try {
    await fs.unlink(path.resolve(normalizedPath));
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
};

const getUploadedFiles = (files) => {
  if (!files) return [];
  if (Array.isArray(files)) return files;

  return Object.values(files).flat();
};

const router=Router()

router.get("/", async (req, res, next) => {
  try {
    const result = await profile(req.query.id);
    return res.status(200).json({ message: "Profile", result });
  } catch (error) {
    next(error);
  }
})
export default router


export const uploadImage = [
  upload.single("image"),
  (req, res) => {
    res.json({
      message: "Uploaded successfully",
      file: req.file,
    });
  },
];

export const getProfile = async (req, res, next) => {
  try {
    const user = req.user.toObject();

    if (user.role !== "admin") {
      delete user.profileVisitCount;
    }

    res.json({ user });
  } catch (err) {
    next(err);
  }
};

export const uploadCoverPictures = async (req, res, next) => {
  try {
    const files = getUploadedFiles(req.files);
    const existingCoverPictures = req.user.coverPictures || [];
    const totalCoverPictures = existingCoverPictures.length + files.length;

    if (totalCoverPictures !== 2) {
      await Promise.all(files.map((file) => deleteImageFromDisk(file.path)));

      return res.status(400).json({
        message: "Cover pictures total must equal 2",
        existingImages: existingCoverPictures.length,
        uploadedImages: files.length,
      });
    }

    req.user.coverPictures = [
      ...existingCoverPictures,
      ...files.map(getUploadedFilePath),
    ];

    await req.user.save();

    return res.status(200).json({
      message: "Cover pictures uploaded successfully",
      coverPictures: req.user.coverPictures,
    });
  } catch (err) {
    next(err);
  }
};

export const uploadProfilePicture = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Profile picture is required" });
    }

    req.user.gallery = req.user.gallery || [];

    if (req.user.profilePicture) {
      req.user.gallery.push(req.user.profilePicture);
    }

    req.user.profilePicture = getUploadedFilePath(req.file);

    await req.user.save();

    return res.status(200).json({
      message: "Profile picture uploaded successfully",
      profilePicture: req.user.profilePicture,
      gallery: req.user.gallery,
    });
  } catch (err) {
    next(err);
  }
};

export const removeProfilePicture = async (req, res, next) => {
  try {
    if (!req.user.profilePicture) {
      return res.status(404).json({ message: "Profile picture not found" });
    }

    await deleteImageFromDisk(req.user.profilePicture);
    req.user.profilePicture = null;

    await req.user.save();

    return res.status(200).json({
      message: "Profile picture deleted successfully",
    });
  } catch (err) {
    next(err);
  }
};

export const visitProfile = async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $inc: { profileVisitCount: 1 } },
      { new: true }
    ).select("firstName lastName email profilePicture coverPictures gallery");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({
      message: "Profile",
      user,
    });
  } catch (err) {
    next(err);
  }
};

export const getProfileVisitCount = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select("profileVisitCount");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({
      profileVisitCount: user.profileVisitCount,
    });
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const user = await updateProfileDetails(req.user._id, req.body);

    return res.status(200).json({
      message: "Profile updated successfully",
      user: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: "Current password and new password are required",
      });
    }

    await updatePassword(req.user._id, { currentPassword, newPassword });

    return res.status(200).json({
      message: "Password updated successfully",
    });
  } catch (err) {
    next(err);
  }
};

