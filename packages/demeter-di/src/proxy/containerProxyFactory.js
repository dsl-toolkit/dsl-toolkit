const now = require('../lib/now.js')

module.exports = (results, factories, services, parameters, composedStore, loggerTool, observers, dependencyNames) => {
  // names of the services being built right now, innermost last
  const building = []

  // Without observers nothing below is measured or recorded.
  const observed = (kind, prop, cached, produce) => {
    if (!observers.length) return produce()
    const requestedBy = building.length ? building[building.length - 1] : null
    const started = now()
    building.push(prop)
    let value
    try {
      value = produce()
    } finally {
      building.pop()
    }
    const record = {
      kind,
      name: prop,
      dependencies: dependencyNames[prop] || [],
      requestedBy,
      cached,
      duration: cached || kind === 'define' ? 0 : now() - started,
      value
    }
    observers.forEach(observer => observer(record))
    return value
  }

  return new Proxy(results, {
    get: (obj, prop) => {
      if (Object.keys(obj).includes(prop)) {
        const thisIsAFactory = factories.includes(prop)
        const thisIsAService = services.includes(prop)
        if (parameters.includes(prop)) {
          loggerTool()(`getting parameter ${prop}`);
          return observed('define', prop, false, () => obj[prop])}

        if (thisIsAService){
          loggerTool()(`getting service ${prop}`);
          if (Object.keys(composedStore).includes(prop)) {
            return observed('compose', prop, true, () => composedStore[prop])}
          return observed('compose', prop, false, () => composedStore[prop] = obj[prop]())}

        if (thisIsAFactory){
          loggerTool()(`getting factory ${prop}`);
          return observed('create', prop, false, () => obj[prop]())
        }

        return obj[prop]
      }},

    set: (obj, prop, value) => {
      return false}})}
