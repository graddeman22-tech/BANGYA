import { z } from 'zod';
import { phoneRegex } from '@bangya/shared';
import { prisma } from '@/server/prisma';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid email')
    .optional()
    .or(z.literal('')),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid phone number (e.g. 8953148406 or +918953148406)'),
  subject: z.string().trim().min(3, 'Enter a subject').max(150),
  message: z.string().trim().min(10, 'Please share at least 10 characters').max(2000),
});

export async function POST(request: Request) {
  return guard(async () => {
    const { fullName, email, phone, subject, message } = await parseJsonBody(
      request,
      contactSchema
    );

    const saved = await prisma.contactSubmission.create({
      data: {
        fullName,
        email: email || null,
        phone,
        subject,
        message,
        status: 'OPEN',
      },
    });

    return ok(
      {
        id: saved.id,
        status: saved.status,
        message: 'Thank you for contacting BANGYA. Our team has received your inquiry.',
      },
      201
    );
  });
}
