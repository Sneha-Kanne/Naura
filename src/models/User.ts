import mongoose, { Schema, model, models, Document } from 'mongoose';

export interface IUser extends Document {
    password: string;
    passwordLookup?: string;
    createdAt: Date;
}

const UserSchema = new Schema<IUser>({
    password: { type: String, required: true },
    // HMAC lookup allows account lookup without storing or indexing raw passwords.
    passwordLookup: { type: String, unique: true, sparse: true, select: false },
    createdAt: { type: Date, default: Date.now },
});

const User = models.User || model<IUser>('User', UserSchema);
export default User;
