import { SendToMobile, AccountBalance, PhoneAndroid, Bolt, CreditCard, Flight, Train, DirectionsBus, AddCard, SatelliteAlt, Toll, Router, HealthAndSafety, RequestQuote } from '@mui/icons-material'
import type { ReactNode } from 'react'

export const SERVICES: Record<string, [icon: ReactNode, label: string, target?: string]> = {
  phone: [<SendToMobile />, 'Send money', 'Mobile number or UPI ID'],
  bank: [<AccountBalance />, 'Bank transfer', 'Account number and IFSC'],
  add: [<AddCard />, 'Add money'],
  recharge: [<PhoneAndroid />, 'Mobile recharge', 'Mobile number'],
  electricity: [<Bolt />, 'Electricity bill', 'Consumer number'],
  fastag: [<Toll />, 'FASTag', 'Vehicle number'],
  dth: [<SatelliteAlt />, 'DTH', 'Subscriber ID'],
  broadband: [<Router />, 'Broadband', 'Account number'],
  'credit-card': [<CreditCard />, 'Card bill', 'Card last 4 digits'],
  insurance: [<HealthAndSafety />, 'Insurance', 'Policy number'],
  loan: [<RequestQuote />, 'Loan EMI', 'Loan account number'],
  flight: [<Flight />, 'Flights'], train: [<Train />, 'Trains'], bus: [<DirectionsBus />, 'Buses'],
}
