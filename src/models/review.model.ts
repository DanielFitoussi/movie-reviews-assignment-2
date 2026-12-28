import { Schema, Types, model } from 'mongoose';
import { TextAnalysis } from '../analysis/analysis.schema';

const ANALYSIS_STATUSES = ['pending', 'completed', 'failed'] as const;

// Everything except status is set only when the analysis completed.
export interface IReviewAnalysis {
  status: (typeof ANALYSIS_STATUSES)[number];
  textAnalysis?: TextAnalysis;
  ratingMismatch?: boolean;
  analyzerVersion?: string;
  // Only for the versions that use a model.
  llmModel?: string; // not "model": Mongoose documents have a method with that name
  promptVersion?: number;
  analyzedAt?: Date;
}

export interface IReview {
  movieId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  text: string;
  analysis: IReviewAnalysis;
}

const analysisSchema = new Schema<IReviewAnalysis>(
  {
    status: { type: String, enum: ANALYSIS_STATUSES, required: true, default: 'pending' },
    // Mixed: its shape is already checked by the Zod schema before saving.
    textAnalysis: { type: Schema.Types.Mixed },
    ratingMismatch: Boolean,
    analyzerVersion: String,
    llmModel: String,
    promptVersion: Number,
    analyzedAt: Date,
  },
  { _id: false },
);

const reviewSchema = new Schema<IReview>(
  {
    movieId: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 10,
      validate: { validator: Number.isInteger, message: 'rating must be an integer' },
    },
    text: { type: String, required: true, trim: true },
    analysis: { type: analysisSchema, default: () => ({ status: 'pending' }) },
  },
  { timestamps: true },
);

// One review per user per movie. The database itself rejects a second one,
// even if two requests arrive at the same moment.
reviewSchema.index({ movieId: 1, userId: 1 }, { unique: true });

export const Review = model<IReview>('Review', reviewSchema);
