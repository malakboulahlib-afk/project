require('dotenv').config();
const { query } = require('./db');

async function test() {
  try {
    const rows = await query(
      `SELECT
         u.id, u.first_name, u.last_name,
         t.primary_specialization, t.specialties, t.languages,
         t.years_experience, t.session_fee, t.bio,
         t.practice_address, t.available_days, t.verification_status,
         COALESCE(AVG(r.rating), 0)  AS avg_rating,
         COUNT(DISTINCT r.id)        AS review_count,
         COUNT(DISTINCT s.id)        AS session_count
       FROM users u
       JOIN therapists t ON t.user_id = u.id
       LEFT JOIN reviews r  ON r.therapist_id = u.id
       LEFT JOIN sessions s ON s.therapist_id = u.id AND s.status IN ('completed','confirmed')
       WHERE u.is_active = 1
         AND t.verification_status = 'approved'
       GROUP BY u.id, t.user_id`,
      []
    );
    console.log('OK:', JSON.stringify(rows, null, 2));
  } catch (e) {
    console.error('ERROR:', e.message);
  }
  process.exit();
}

test();