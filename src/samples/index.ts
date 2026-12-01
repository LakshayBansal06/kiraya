import type { StateCode } from '../engine/types'

/**
 * Three sample agreements, one per state. They are fictional: names, addresses and
 * amounts are invented, and each is seeded with a realistic mix of fair and unfair terms.
 */
export interface Sample {
  id: string
  state: StateCode
  city: string
  title: string
  kind: string
  text: string
}

const mumbai = `LEAVE AND LICENCE AGREEMENT

This Leave and Licence Agreement is made at Mumbai on this 1st day of December 2026 BETWEEN Mr. Rajesh Kulkarni, residing at 12 Shivaji Park Road, Dadar West, Mumbai 400028, hereinafter called the "LICENSOR" of the One Part AND Ms. Ananya Iyer, residing at Flat 4, Sunrise CHS, Pune 411004, hereinafter called the "LICENSEE" of the Other Part.

WHEREAS the Licensor is the owner of Flat No. 702, 7th Floor, Sea Breeze CHS, Andheri West, Mumbai 400053 (the "said premises") and has agreed to grant the Licensee leave and licence to use the said premises on the terms below.

1. Period. The licence is granted for a period of 11 (Eleven) months commencing from 1st December 2026 and ending on 31st October 2027.

2. Licence Fee. The Licensee shall pay a monthly licence fee of Rs. 42,000/- (Rupees Forty Two Thousand Only) on or before the 5th day of each English calendar month, in advance.

3. Security Deposit. The Licensee has paid an interest-free refundable security deposit of Rs. 2,50,000/- (Rupees Two Lakhs Fifty Thousand Only) to the Licensor. The deposit shall be refunded within 30 days of the Licensee vacating the premises, after adjusting any unpaid dues.

4. Painting. At the time of vacating, one month's licence fee shall be deducted from the security deposit towards painting and cleaning charges of the premises, irrespective of the condition of the premises.

5. Lock-in. The parties agree to a lock-in period of 6 (six) months. If the Licensee vacates the premises during the lock-in period, the Licensee shall pay the licence fee for the remaining lock-in period.

6. Notice. After the lock-in period, the Licensee may terminate this agreement by giving 2 (two) months' prior written notice, and the Licensor may terminate this agreement by giving 1 (one) month's written notice.

7. Increase. On renewal, the licence fee shall be increased by 10% over the last paid licence fee.

8. Utilities. Electricity, water and society maintenance charges shall be paid by the Licensee as per actuals. In case the licence fee remains unpaid for more than 15 days, the Licensor shall be entitled to disconnect the electricity and water supply to the said premises.

9. Inspection. The Licensor or his agents shall be entitled to enter and inspect the premises at any time without prior notice.

10. Subletting. The Licensee shall not sub-let, assign or part with possession of the premises or any part thereof.

11. Overstay. If the Licensee fails to vacate the premises on expiry or earlier termination, the Licensee shall pay three times the licence fee for every month of such overstay.

12. Use. The premises shall be used only for residential purposes by the Licensee and her family.

13. Stamp Duty. The stamp duty on this agreement shall be borne equally by both parties.

IN WITNESS WHEREOF the parties have signed this agreement on the day and year first written above.`

const bengaluru = `RENTAL AGREEMENT

This Rental Agreement is executed at Bengaluru on 1st December 2026 between Mrs. Lakshmi Narayan, residing at 45, 3rd Cross, Jayanagar, Bengaluru 560041 (hereinafter called the "OWNER") and Mr. Arjun Mehta, working at a software firm in Whitefield, Bengaluru (hereinafter called the "TENANT").

The Owner has agreed to let out the residential flat bearing No. B-1204, Prestige Lakeside, Varthur Road, Bengaluru 560087, Karnataka (the "Schedule Property") to the Tenant on the following terms and conditions:

1. The tenancy shall be for a period of 11 months commencing from 01-12-2026.

2. The Tenant shall pay a monthly rent of Rs.35,000/- (Rupees Thirty Five Thousand only) on or before the 5th of every month.

3. The Tenant has paid a sum of Rs.3,50,000/- (Rupees Three Lakhs Fifty Thousand only) as refundable security deposit, equivalent to ten months' rent. The Owner shall return the deposit only after the new tenant occupies the Schedule Property.

4. At the time of vacating, the Tenant shall bear the cost of painting the entire flat, which shall be deducted from the security deposit.

5. The rent shall be increased by 5% on every renewal of this agreement.

6. Either party may terminate this agreement by giving one month's notice in writing to the other party.

7. The Tenant shall carry out minor day-to-day repairs such as replacement of bulbs, tap washers and fuses at his own cost. Major and structural repairs shall be the responsibility of the Owner.

8. The Owner may inspect the Schedule Property with 24 hours' prior notice to the Tenant, at a mutually convenient time.

9. Guests and visitors shall not be allowed to stay in the Schedule Property without the prior written permission of the Owner.

10. The Tenant shall not sub-let the Schedule Property to any other person.

11. The Tenant shall pay electricity and water charges as per the meter readings directly to BESCOM and BWSSB.

12. This agreement is executed on e-stamp paper of appropriate value.

Signed by the Owner and the Tenant in the presence of witnesses.`

const delhi = `RENT AGREEMENT

This Rent Agreement is made at New Delhi on this 1st day of December, 2026 between Shri Vikram Malhotra, R/o C-14, Greater Kailash Part I, New Delhi 110048 (hereinafter called the LANDLORD) and Ms. Priya Sharma, R/o Sector 15, Rohini, Delhi 110089 (hereinafter called the TENANT).

WHEREAS the Landlord is the owner of the second floor of property No. D-27, Lajpat Nagar II, New Delhi 110024 and has agreed to let out the same to the Tenant.

NOW THIS AGREEMENT WITNESSETH AS UNDER:

1. That the tenancy shall be for a period of 24 (twenty four) months commencing from 01.12.2026.

2. That the Tenant shall pay a monthly rent of Rs. 28,000/- (Rupees Twenty Eight Thousand only) in advance on or before the 7th day of each month.

3. That the Tenant has paid Rs. 56,000/- (Rupees Fifty Six Thousand only) as interest-free security deposit, which shall be refunded at the time of vacating the premises after deducting dues, if any.

4. That the rent shall be increased by 10% every year.

5. That the Landlord may terminate this tenancy at any time without assigning any reason and without any prior notice. The Tenant shall give two months' notice before vacating.

6. That in case of delay in payment of rent, the Tenant shall pay a late fee of Rs. 500/- per day of delay.

7. That the Tenant shall be responsible for all repairs to the premises including structural repairs, plumbing and wiring, at her own cost.

8. That if the rent remains unpaid for two months, the Landlord shall be entitled to lock the premises and remove the Tenant's belongings without recourse to any court.

9. That the Tenant waives all rights to approach any court, police or authority in respect of any dispute arising out of this agreement, and the decision of the Landlord shall be final and binding.

10. That the Tenant shall not sublet the premises or any portion thereof.

11. That the premises shall be used for residential purposes only.

12. That the Tenant shall get her police verification done within 15 days.

IN WITNESS WHEREOF both parties have signed this agreement at New Delhi.`

export const SAMPLES: Sample[] = [
  { id: 'mumbai-licence', state: 'MH', city: 'Mumbai', title: 'Andheri West flat, leave and licence', kind: 'Leave and licence, 11 months', text: mumbai },
  { id: 'bengaluru-rental', state: 'KA', city: 'Bengaluru', title: 'Varthur Road flat, rental agreement', kind: 'Rental agreement, 11 months', text: bengaluru },
  { id: 'delhi-rent', state: 'DL', city: 'New Delhi', title: 'Lajpat Nagar floor, rent agreement', kind: 'Rent agreement, 24 months', text: delhi },
]
