import mongoose, { Schema, model, models, Document } from 'mongoose';

export interface ITask extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  dueDate?: Date;
  status: 'pending' | 'completed' | 'missed';
  createdAt: Date;
  completedAt?: Date;
  missedAt?: Date;
}

const TaskSchema = new Schema<ITask>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 2000 },
  dueDate: { type: Date },
  status: {
    type: String,
    enum: ['pending', 'completed', 'missed'],
    default: 'pending'
  },
  createdAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
  missedAt: { type: Date },
});

TaskSchema.index({ userId: 1, createdAt: -1 });
const Task = models.Task || model<ITask>('Task', TaskSchema);
export default Task;
