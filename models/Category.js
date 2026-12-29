import mongoose from 'mongoose'

const categorySchema = new mongoose.Schema({
  // Identifiant stable, stocke dans Product.category — ne change jamais,
  // meme si le nom affiche est modifie.
  value: { type: String, required: true, unique: true },
  label: { type: String, required: true, trim: true, maxlength: 40 },
  emoji: { type: String, default: '✨', trim: true, maxlength: 16 },
  order: { type: Number, default: 0 },
}, { timestamps: true })

const Category = mongoose.model('Category', categorySchema)
export default Category
