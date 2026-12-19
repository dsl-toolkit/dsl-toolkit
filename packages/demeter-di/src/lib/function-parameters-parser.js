const COMMENTS = /((\/\/.*$)|(\/\*[\s\S]*?\*\/))/mg
const SPACES = /\s/mg
const NEW_LINES = /\r?\n|\r/mg
// The `async` keyword, not a name that merely starts with it (`asyncStorage`)
// and not a parameter that is itself called `async` (`async => ...`).
const ASYNC = /^\s*async(?:\s+|(?=\())(?!\s*=)/
// The `static` keyword in front of a class method, not a name containing it
// (`staticPath`).
const ES6_STATIC = /^\s*static\s+/
const nonVarChars = ['=', '(', ')', ',']
function* matchNexter(string) {
    function updateIndex(stringIndex) {
        return indexes.map((foundAt, i) => {
            if (foundAt === stringIndex) {
                return string.indexOf(nonVarChars[i], foundAt + 1)
            }
            return foundAt
        })
    }
    function minIndex() {
        return Math.min.apply(Math, indexes
            .filter(i => i > -1))
    }
    let indexes = nonVarChars
        .map(c => string.indexOf(c))
    let index = 0
    while (index !== Infinity) {
        const nextIndex = minIndex()
        if (nextIndex !== Infinity) {
            const subString = string.slice(index, nextIndex)
            const ret = {
                subString,
                start: index,
                end: nextIndex
            }
            yield ret
        }
        else {
            const subString = string.slice(index)
            const ret = {
                subString,
                start: index,
                end: string.length
            }
            yield ret
        }
        index = nextIndex
        indexes = updateIndex(index)
    }
}
function parse(input) {
    const gen = matchNexter(input
        .toString()
        .replace(ES6_STATIC, '')
        .replace(NEW_LINES, '')
        .replace(COMMENTS, '')
        .replace(ASYNC, '')
        .replace(SPACES, ''))
    let next = gen.next()
    let value = next.value
    let argsEnded = false
    let firstVar = true
    let depth = {
        defaultParams: 0,
        parenthesis: 0
    }
    const vars = []
    if (value && value.subString && value.subString.length) {
        vars.push(value.subString)
    }
    next = gen.next()
    value = next.value
    while (value !== undefined && !argsEnded) {
        const firstChar = value.subString[0]
        if (firstChar === '=') {
            if (value.subString[1] === '>' && depth.defaultParams === 0) {
                argsEnded = true
            }
            else {
                depth.defaultParams++
            }
        }
        else if (firstChar === '(' && !firstVar && vars.length) {
            firstVar = true
            depth.parenthesis++
        }
        else if (firstChar === '(' && firstVar) {
            vars.pop()
            const newVar = value.subString.slice(1)
            if (newVar.length) {
                vars.push(newVar)
            }
            firstVar = false
        }
        else if (firstChar === ')' && depth.parenthesis > 0) {
            depth.parenthesis--
        }
        else if (firstChar === ')' && depth.parenthesis === 0) {
            argsEnded = true
        }
        else {
            const newVar = value.subString.slice(1)
            if (depth.parenthesis === 0) {
                depth.defaultParams = 0
                vars.push(newVar)
            }
        }
        next = gen.next()
        value = next.value
    }
    return vars
}

module.exports = parse
