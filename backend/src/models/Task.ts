import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import type { Priority, TaskStatus } from '../types';

export interface ITask extends Document {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  priority: Priority;
  status: TaskStatus;
  assigneeId?: Types.ObjectId;
  creatorId: Types.ObjectId;
  projectId: Types.ObjectId;
  organizationId: Types.ObjectId;
  dueDate?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const taskSchema = new Schema<ITask>(
  {
    title: { type: String, required: true },
    description: { type: String },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    status: {
      type: String,
      enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'],
      default: 'TODO',
    },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User' },
    creatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    dueDate: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

// Indexes on frequently queried fields
taskSchema.index({ status: 1 });
taskSchema.index({ assigneeId: 1 });
taskSchema.index({ dueDate: 1 });
taskSchema.index({ projectId: 1 });
taskSchema.index({ priority: 1 });
taskSchema.index({ organizationId: 1 });

export const Task: Model<ITask> = mongoose.model('Task', taskSchema);
