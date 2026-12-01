const rangesOverlap = (startA, endA, startB, endB) => startA < endB && endA > startB;

export function isArrivalUnavailable(date, { bookings = [], blockedDates = [] }) {
  return bookings.some((booking) => date >= booking.check_in && date < booking.check_out)
    || blockedDates.some((range) => date >= range.start_date && date < range.end_date);
}

export function isDepartureUnavailable(checkIn, checkOut, { bookings = [], blockedDates = [] }) {
  if (!checkIn || !checkOut || checkOut <= checkIn) return true;

  return bookings.some((booking) =>
    rangesOverlap(checkIn, checkOut, booking.check_in, booking.check_out),
  ) || blockedDates.some((range) =>
    rangesOverlap(checkIn, checkOut, range.start_date, range.end_date),
  );
}
