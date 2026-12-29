import asyncHandler from 'express-async-handler'
import Category from '../models/Category.js'
import Collection from '../models/Collection.js'
import Product from '../models/Product.js'

// Categorie de repli : recoit les produits d'une categorie supprimee.
// Elle ne peut donc pas etre supprimee.
const FALLBACK_CATEGORY = 'autres'

const DEFAULT_CATEGORIES = [
  { value: 'pack_special', label: 'Pack Spécial', emoji: '🎁', order: 0 },
  { value: 'colliers',     label: 'Colliers',     emoji: '📿', order: 1 },
  { value: 'bracelets',    label: 'Bracelets',    emoji: '💎', order: 2 },
  { value: 'bagues',       label: 'Bagues',       emoji: '💍', order: 3 },
  { value: 'lunettes',     label: 'Lunettes',     emoji: '🕶️', order: 4 },
  { value: 'montres',      label: 'Montres',      emoji: '⌚', order: 5 },
  { value: 'Sacas',        label: 'Sacs',         emoji: '👜', order: 6 },
  { value: FALLBACK_CATEGORY, label: 'Autres',    emoji: '✨', order: 9999 },
]

// Cree les categories d'origine au tout premier appel uniquement.
export const loadCategories = async () => {
  const categories = await Category.find().sort({ order: 1, createdAt: 1 })
  if (categories.length > 0) return categories

  await Category.init() // index unique pret avant l'insertion
  try {
    await Category.insertMany(DEFAULT_CATEGORIES, { ordered: false })
  } catch (error) {
    // Deux premiers appels simultanes : l'autre a deja insere
    if (error.code !== 11000) throw error
  }

  return Category.find().sort({ order: 1, createdAt: 1 })
}

export const categoryExists = async (value) => {
  const categories = await loadCategories()
  return categories.some((c) => c.value === value)
}

// "Boucles d'oreilles" -> "boucles-d-oreilles"
const slugify = (label) =>
  label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const cleanLabel = (label, res) => {
  const cleaned = typeof label === 'string' ? label.trim() : ''
  if (!cleaned) {
    res.status(400)
    throw new Error('Le nom de la catégorie est requis')
  }
  if (cleaned.length > 40) {
    res.status(400)
    throw new Error('Le nom ne doit pas dépasser 40 caractères')
  }
  return cleaned
}

const cleanEmoji = (emoji) =>
  (typeof emoji === 'string' && emoji.trim().slice(0, 16)) || '✨'

const assertLabelIsFree = (categories, label, res, ignoredId) => {
  const taken = categories.some(
    (c) => c._id.toString() !== ignoredId && c.label.toLowerCase() === label.toLowerCase()
  )
  if (taken) {
    res.status(400)
    throw new Error('Cette catégorie existe déjà')
  }
}

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
export const getCategories = asyncHandler(async (req, res) => {
  res.json(await loadCategories())
})

// @desc    Create category
// @route   POST /api/categories
// @access  Admin
export const createCategory = asyncHandler(async (req, res) => {
  const label = cleanLabel(req.body.label, res)
  const categories = await loadCategories()
  assertLabelIsFree(categories, label, res)

  // Un nom sans lettres latines (ex: arabe) donne un slug vide.
  // Le suffixe evite aussi les collisions et la valeur reservee "all".
  const slug = slugify(label)
  const isUsable = slug && slug !== 'all' && !categories.some((c) => c.value === slug)
  const value = isUsable ? slug : (slug || 'categorie') + '-' + Date.now().toString(36)

  const lastOrder = Math.max(
    -1,
    ...categories.filter((c) => c.value !== FALLBACK_CATEGORY).map((c) => c.order)
  )

  const category = await Category.create({
    value,
    label,
    emoji: cleanEmoji(req.body.emoji),
    order: lastOrder + 1,
  })

  res.status(201).json(category)
})

// @desc    Update category name / emoji
// @route   PUT /api/categories/:id
// @access  Admin
export const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id)
  if (!category) {
    res.status(404)
    throw new Error('Catégorie introuvable')
  }

  if (req.body.label !== undefined) {
    const label = cleanLabel(req.body.label, res)
    assertLabelIsFree(await loadCategories(), label, res, category._id.toString())
    category.label = label
  }
  if (req.body.emoji !== undefined) category.emoji = cleanEmoji(req.body.emoji)

  res.json(await category.save())
})

// @desc    Delete category — ses produits passent dans "Autres"
// @route   DELETE /api/categories/:id
// @access  Admin
export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id)
  if (!category) {
    res.status(404)
    throw new Error('Catégorie introuvable')
  }

  if (category.value === FALLBACK_CATEGORY) {
    res.status(400)
    throw new Error('Cette catégorie ne peut pas être supprimée')
  }

  const card = await Collection.findOne({ category: category.value })
  if (card) {
    res.status(400)
    throw new Error(
      'Catégorie utilisée par la carte "' + card.label + '" — changez-la d\'abord dans Collections'
    )
  }

  const { modifiedCount } = await Product.updateMany(
    { category: category.value },
    { category: FALLBACK_CATEGORY }
  )
  await category.deleteOne()

  res.json({ message: 'Catégorie supprimée', movedProducts: modifiedCount })
})
