/**
 * Approximate solar position (NOAA-style simplified formulas): good to about a
 * degree, which is plenty for daylight studies of a house.
 */
export interface SunPosition {
    azimuth: number
    elevation: number
}

export const solarPosition = (latitude: number, dayOfYear: number, hour: number): SunPosition => {
    const rad = Math.PI / 180
    const declination = 23.44 * Math.sin(rad * (360 / 365) * (dayOfYear - 81))
    const hourAngle = 15 * (hour - 12)
    const lat = latitude * rad
    const dec = declination * rad
    const ha = hourAngle * rad

    const sinElevation = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)
    const elevation = Math.asin(Math.max(-1, Math.min(1, sinElevation)))

    const cosAzimuth = (Math.sin(dec) - Math.sin(elevation) * Math.sin(lat)) / (Math.cos(elevation) * Math.cos(lat) || 1e-9)
    let azimuth = Math.acos(Math.max(-1, Math.min(1, cosAzimuth))) / rad

    if (hourAngle > 0) azimuth = 360 - azimuth

    return { azimuth, elevation: elevation / rad }
}

export const dayLabel = (dayOfYear: number): string => {
    const date = new Date(Date.UTC(2026, 0, 1))
    date.setUTCDate(dayOfYear)
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export const hourLabel = (hour: number): string => {
    const h = Math.floor(hour)
    const m = Math.round((hour - h) * 60)
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
