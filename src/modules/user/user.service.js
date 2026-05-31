import bcrypt from "bcrypt";
import User from "./user.model.js";
import { SALT_ROUND } from "../../config/config.service.js";

export const profile = async (id) => {
  if (!id) {
    return null;
  }

  return User.findById(id).select(
    "firstName lastName email profilePicture coverPictures gallery"
  );
};

export const updateProfileDetails = async (userId, { firstName, lastName }) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  if (firstName) user.firstName = firstName.trim();
  if (lastName) user.lastName = lastName.trim();

  await user.save();

  return user;
};

export const updatePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  if (!user.password) {
    throw new Error("Password change is unavailable for this account");
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    throw new Error("Current password is incorrect");
  }

  user.password = await bcrypt.hash(newPassword, SALT_ROUND);
  await user.save();

  return user;
};
