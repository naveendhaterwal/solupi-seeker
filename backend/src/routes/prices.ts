import { Router } from 'express';
import { z } from 'zod';
import { getPrices } from '../services/swap/jupiter.js';
import { getLiveExchangeRate } from '../services/quote/quoteService.js';
import { HttpError } from '../utils/errors.js';

export const pricesRouter = Router();

const PricesQuerySchema = z.object({
  mints: z.string().min(1, 'mints parameter is required'),
});

pricesRouter.get('/', async (req, res, next) => {
  try {
    const parsed = PricesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_REQUEST', 'Missing or invalid mints query parameter');
    }

    const mintList = parsed.data.mints
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    if (mintList.length === 0) {
      return res.json({});
    }

    const [pricesMap, { rate: inrRate }] = await Promise.all([
      getPrices(mintList),
      getLiveExchangeRate(),
    ]);

    const result: Record<string, { usdPrice: number; inrPrice: number; change24h: number } | null> = {};

    for (const m of mintList) {
      const p = pricesMap.get(m);
      if (p && typeof p.usdPrice === 'number') {
        // A unit price, not an amount: keep significant digits (BONK is ₹0.0002; rounding to paise made it 0).
        const inrPrice = Number((p.usdPrice * inrRate).toPrecision(8));
        result[m] = {
          usdPrice: p.usdPrice,
          inrPrice,
          change24h: p.priceChange24h ?? 0,
        };
      } else {
        result[m] = null;
      }
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
