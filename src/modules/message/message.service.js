import Message from "./message.model.js";
import User from "../user/user.model.js";

export const createMessage = async ({ receiverId, content }) => {
  if (!receiverId || !content?.trim()) {
    throw new Error("Receiver and message content are required");
  }

  const user = await User.findById(receiverId);
  if (!user) {
    throw new Error("Receiver not found");
  }

  const message = await Message.create({
    receiverId,
    content: content.trim(),
  });

  return message;
};

export const getInbox = async (userId) => {
  return Message.find({ receiverId: userId }).sort({ createdAt: -1 });
};

export const getMessageById = async ({ userId, messageId }) => {
  const message = await Message.findOne({
    _id: messageId,
    receiverId: userId,
  });

  if (!message) {
    throw new Error("Message not found");
  }

  return message;
};
