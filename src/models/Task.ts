import mongoose, { Schema, model, models, Document } from 'mongoose';

export type TaskStatus = 'pending' | 'completed' | 'missed';

export interface ITask extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  dueDate?: Date | null;
  status: TaskStatus;
  createdAt: Date;
  completedAt?: Date | null;
  missedAt?: Date | null;
}

const TaskSchema = new Schema<ITask>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, trim: true, maxlength: 500 },
  description: { type: String, trim: true, maxlength: 5000 },
  dueDate: { type: Date, default: null },
  status: {
    type: String,
    enum: ['pending', 'completed', 'missed'],
    default: 'pending'
  },
  createdAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
  missedAt: { type: Date, default: null },
});

const Task = models.Task || model<ITask>('Task', TaskSchema);
export default Task;
