const compose = require('./container-methods/compose.js')
const create = require('./container-methods/create.js')
const define = require('./container-methods/define.js')
const createStats = require('./stats.js')

const methods = {compose, create, define}

const demeterDi = module.exports = (parameters, results = {}, requireModuleInstance, infoList = {}) => {
  const loggerArument = parameters.arguments('logger', 'allEntries', false),
  [loggerToolContainer] = loggerArument ? loggerArument[0] : [{}]
    const loggerTool = () => (...args) => {

      !loggerToolContainer.logger &&
      loggerToolContainer.logsTillLoggerDefined &&
      (console.log)(...args)

      loggerToolContainer.logger && (loggerToolContainer.logger)('|demeter-di|',...args)
    },
    observers = parameters.arguments('observe', 'allEntries', []).map(([observer]) => {
      if (typeof observer !== 'function') {
        throw new TypeError('demeter-di: observe() expects a function')}
      return observer}),
    // an empty call ends the chain, so stats is switched on with `.stats(true)`
    // (or a bare `.stats`) and can be switched off again with `.stats(false)`
    statsEntries = parameters.arguments('stats', 'allEntries', false),
    statsRequested = statsEntries && !statsEntries.some(([enabled]) => enabled === false),
    stats = statsRequested ? createStats() : false,
    dependencyNames = {},
    baseProxy = require('./proxy/index.js')(parameters, results, loggerTool,
      stats ? [stats.observer].concat(observers) : observers, dependencyNames),
    containerKindData = ['define', 'compose', 'create'],
    containerMethods = []

  containerKindData.forEach((kind) => {
    containerMethods.push(methods[kind])})

  const registeredKeys = containerMethods.map(method => method
    (parameters, infoList, results,requireModuleInstance, baseProxy, loggerTool, dependencyNames))

  const notHiddenReaches = {}

  return require('./proxy/hidden-tags-proxy/index.js')
    (notHiddenReaches)
      (baseProxy, containerKindData, registeredKeys, stats)}

module.exports.containerFactory = require('dsl-framework')()((e, parameters) => demeterDi(parameters))

module.exports.containerFactoryFactory = () => require('dsl-framework')()((e, parameters) => demeterDi(parameters))

module.exports.DslFrameworkFactory = (callbackFunction) => require('dsl-framework')()(callbackFunction)
