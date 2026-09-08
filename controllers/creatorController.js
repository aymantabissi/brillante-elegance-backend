import asyncHandler from 'express-async-handler'
import Order from '../models/Order.js'
import PromoCode from '../models/PromoCode.js'
import User from '../models/User.js'

// =====================================================
// GET /api/creator/stats
// CREATOR ONLY — donnees du dashboard d'affiliation
// =====================================================
export const getCreatorStats = asyncHandler(async (req, res) => {
  const creatorId = req.user._id

  const [promoCode, orders, user] = await Promise.all([
    PromoCode.findOne({ owner: creatorId }),
    Order.find({ creator: creatorId }).sort({ createdAt: -1 }),
    User.findById(creatorId),
  ])

  const pendingOrders = orders.filter((o) => !o.commissionCredited && o.paymentStatus !== 'cancelled')
  const creditedOrders = orders.filter((o) => o.commissionCredited)
  const cancelledOrders = orders.filter((o) => !o.commissionCredited && o.paymentStatus === 'cancelled')

  const pendingCommission = pendingOrders.reduce((sum, o) => sum + o.commissionAmount, 0)

  res.json({
    promoCode,
    balance: user.balance,
    totalOrders: orders.length,
    pendingCommission: Number(pendingCommission.toFixed(2)),
    pendingOrders,
    creditedOrders,
    cancelledOrders,
  })
})

// =====================================================
// GET /api/creator/admin/overview
// MANAGER / ADMIN — vue d'ensemble de tous les createurs
// (ventes totales, commission en attente, solde credite)
// =====================================================
export const getCreatorsOverview = asyncHandler(async (req, res) => {
  const [creators, promoCodes, orders] = await Promise.all([
    User.find({ role: 'creator' }).select('-password').sort({ createdAt: -1 }),
    PromoCode.find({ owner: { $ne: null } }),
    Order.find({ creator: { $ne: null } }),
  ])

  const overview = creators.map((creator) => {
    const promo = promoCodes.find((p) => p.owner?.toString() === creator._id.toString())
    const creatorOrders = orders.filter((o) => o.creator?.toString() === creator._id.toString())

    const totalSales = creatorOrders.reduce((sum, o) => sum + (o.total || 0), 0)

    const pendingCommission = creatorOrders
      .filter((o) => !o.commissionCredited && o.paymentStatus !== 'cancelled')
      .reduce((sum, o) => sum + (o.commissionAmount || 0), 0)

    return {
      _id: creator._id,
      name: creator.name,
      email: creator.email,
      isActive: creator.isActive,
      balance: creator.balance,
      promoCode: promo ? { code: promo.code, discount: promo.discount, usedCount: promo.usedCount } : null,
      totalOrders: creatorOrders.length,
      totalSales: Number(totalSales.toFixed(2)),
      pendingCommission: Number(pendingCommission.toFixed(2)),
    }
  })

  res.json(overview)
})

// =====================================================
// GET /api/creator/admin/:id
// MANAGER / ADMIN — detail complet d'un createur (meme
// forme que /stats mais pour n'importe quel createur)
// =====================================================
export const getCreatorStatsById = asyncHandler(async (req, res) => {
  const creatorId = req.params.id

  const [promoCode, orders, user] = await Promise.all([
    PromoCode.findOne({ owner: creatorId }),
    Order.find({ creator: creatorId }).sort({ createdAt: -1 }),
    User.findById(creatorId).select('-password'),
  ])

  if (!user) {
    res.status(404)
    throw new Error('Createur introuvable')
  }

  const pendingOrders = orders.filter((o) => !o.commissionCredited && o.paymentStatus !== 'cancelled')
  const creditedOrders = orders.filter((o) => o.commissionCredited)
  const cancelledOrders = orders.filter((o) => !o.commissionCredited && o.paymentStatus === 'cancelled')

  const pendingCommission = pendingOrders.reduce((sum, o) => sum + o.commissionAmount, 0)

  res.json({
    creator: { _id: user._id, name: user.name, email: user.email, isActive: user.isActive },
    promoCode,
    balance: user.balance,
    totalOrders: orders.length,
    pendingCommission: Number(pendingCommission.toFixed(2)),
    pendingOrders,
    creditedOrders,
    cancelledOrders,
  })
})
