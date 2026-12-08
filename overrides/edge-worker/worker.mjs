// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/double-indexed-kv.js
var DoubleIndexedKV = (
  /** @class */
  (function() {
    function DoubleIndexedKV2() {
      this.keyToValue = /* @__PURE__ */ new Map();
      this.valueToKey = /* @__PURE__ */ new Map();
    }
    DoubleIndexedKV2.prototype.set = function(key, value) {
      this.keyToValue.set(key, value);
      this.valueToKey.set(value, key);
    };
    DoubleIndexedKV2.prototype.getByKey = function(key) {
      return this.keyToValue.get(key);
    };
    DoubleIndexedKV2.prototype.getByValue = function(value) {
      return this.valueToKey.get(value);
    };
    DoubleIndexedKV2.prototype.clear = function() {
      this.keyToValue.clear();
      this.valueToKey.clear();
    };
    return DoubleIndexedKV2;
  })()
);

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/registry.js
var Registry = (
  /** @class */
  (function() {
    function Registry2(generateIdentifier) {
      this.generateIdentifier = generateIdentifier;
      this.kv = new DoubleIndexedKV();
    }
    Registry2.prototype.register = function(value, identifier) {
      if (this.kv.getByValue(value)) {
        return;
      }
      if (!identifier) {
        identifier = this.generateIdentifier(value);
      }
      this.kv.set(identifier, value);
    };
    Registry2.prototype.clear = function() {
      this.kv.clear();
    };
    Registry2.prototype.getIdentifier = function(value) {
      return this.kv.getByValue(value);
    };
    Registry2.prototype.getValue = function(identifier) {
      return this.kv.getByKey(identifier);
    };
    return Registry2;
  })()
);

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/class-registry.js
var __extends = /* @__PURE__ */ (function() {
  var extendStatics = function(d, b) {
    extendStatics = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(d2, b2) {
      d2.__proto__ = b2;
    } || function(d2, b2) {
      for (var p in b2) if (Object.prototype.hasOwnProperty.call(b2, p)) d2[p] = b2[p];
    };
    return extendStatics(d, b);
  };
  return function(d, b) {
    if (typeof b !== "function" && b !== null)
      throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
    extendStatics(d, b);
    function __() {
      this.constructor = d;
    }
    d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
  };
})();
var ClassRegistry = (
  /** @class */
  (function(_super) {
    __extends(ClassRegistry2, _super);
    function ClassRegistry2() {
      var _this = _super.call(this, function(c) {
        return c.name;
      }) || this;
      _this.classToAllowedProps = /* @__PURE__ */ new Map();
      return _this;
    }
    ClassRegistry2.prototype.register = function(value, options) {
      if (typeof options === "object") {
        if (options.allowProps) {
          this.classToAllowedProps.set(value, options.allowProps);
        }
        _super.prototype.register.call(this, value, options.identifier);
      } else {
        _super.prototype.register.call(this, value, options);
      }
    };
    ClassRegistry2.prototype.getAllowedProps = function(value) {
      return this.classToAllowedProps.get(value);
    };
    return ClassRegistry2;
  })(Registry)
);

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/util.js
var __read = function(o, n) {
  var m = typeof Symbol === "function" && o[Symbol.iterator];
  if (!m) return o;
  var i = m.call(o), r, ar = [], e;
  try {
    while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
  } catch (error) {
    e = { error };
  } finally {
    try {
      if (r && !r.done && (m = i["return"])) m.call(i);
    } finally {
      if (e) throw e.error;
    }
  }
  return ar;
};
function valuesOfObj(record) {
  if ("values" in Object) {
    return Object.values(record);
  }
  var values = [];
  for (var key in record) {
    if (record.hasOwnProperty(key)) {
      values.push(record[key]);
    }
  }
  return values;
}
function find(record, predicate) {
  var values = valuesOfObj(record);
  if ("find" in values) {
    return values.find(predicate);
  }
  var valuesNotNever = values;
  for (var i = 0; i < valuesNotNever.length; i++) {
    var value = valuesNotNever[i];
    if (predicate(value)) {
      return value;
    }
  }
  return void 0;
}
function forEach(record, run) {
  Object.entries(record).forEach(function(_a) {
    var _b = __read(_a, 2), key = _b[0], value = _b[1];
    return run(value, key);
  });
}
function includes(arr, value) {
  return arr.indexOf(value) !== -1;
}
function findArr(record, predicate) {
  for (var i = 0; i < record.length; i++) {
    var value = record[i];
    if (predicate(value)) {
      return value;
    }
  }
  return void 0;
}

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/custom-transformer-registry.js
var CustomTransformerRegistry = (
  /** @class */
  (function() {
    function CustomTransformerRegistry2() {
      this.transfomers = {};
    }
    CustomTransformerRegistry2.prototype.register = function(transformer) {
      this.transfomers[transformer.name] = transformer;
    };
    CustomTransformerRegistry2.prototype.findApplicable = function(v) {
      return find(this.transfomers, function(transformer) {
        return transformer.isApplicable(v);
      });
    };
    CustomTransformerRegistry2.prototype.findByName = function(name) {
      return this.transfomers[name];
    };
    return CustomTransformerRegistry2;
  })()
);

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/is.js
var getType = function(payload) {
  return Object.prototype.toString.call(payload).slice(8, -1);
};
var isUndefined = function(payload) {
  return typeof payload === "undefined";
};
var isNull = function(payload) {
  return payload === null;
};
var isPlainObject = function(payload) {
  if (typeof payload !== "object" || payload === null)
    return false;
  if (payload === Object.prototype)
    return false;
  if (Object.getPrototypeOf(payload) === null)
    return true;
  return Object.getPrototypeOf(payload) === Object.prototype;
};
var isEmptyObject = function(payload) {
  return isPlainObject(payload) && Object.keys(payload).length === 0;
};
var isArray = function(payload) {
  return Array.isArray(payload);
};
var isString = function(payload) {
  return typeof payload === "string";
};
var isNumber = function(payload) {
  return typeof payload === "number" && !isNaN(payload);
};
var isBoolean = function(payload) {
  return typeof payload === "boolean";
};
var isRegExp = function(payload) {
  return payload instanceof RegExp;
};
var isMap = function(payload) {
  return payload instanceof Map;
};
var isSet = function(payload) {
  return payload instanceof Set;
};
var isSymbol = function(payload) {
  return getType(payload) === "Symbol";
};
var isDate = function(payload) {
  return payload instanceof Date && !isNaN(payload.valueOf());
};
var isError = function(payload) {
  return payload instanceof Error;
};
var isNaNValue = function(payload) {
  return typeof payload === "number" && isNaN(payload);
};
var isPrimitive = function(payload) {
  return isBoolean(payload) || isNull(payload) || isUndefined(payload) || isNumber(payload) || isString(payload) || isSymbol(payload);
};
var isBigint = function(payload) {
  return typeof payload === "bigint";
};
var isInfinite = function(payload) {
  return payload === Infinity || payload === -Infinity;
};
var isTypedArray = function(payload) {
  return ArrayBuffer.isView(payload) && !(payload instanceof DataView);
};
var isURL = function(payload) {
  return payload instanceof URL;
};

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/pathstringifier.js
var escapeKey = function(key) {
  return key.replace(/\./g, "\\.");
};
var stringifyPath = function(path) {
  return path.map(String).map(escapeKey).join(".");
};
var parsePath = function(string) {
  var result = [];
  var segment = "";
  for (var i = 0; i < string.length; i++) {
    var char = string.charAt(i);
    var isEscapedDot = char === "\\" && string.charAt(i + 1) === ".";
    if (isEscapedDot) {
      segment += ".";
      i++;
      continue;
    }
    var isEndOfSegment = char === ".";
    if (isEndOfSegment) {
      result.push(segment);
      segment = "";
      continue;
    }
    segment += char;
  }
  var lastSegment = segment;
  result.push(lastSegment);
  return result;
};

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/transformer.js
var __assign = function() {
  __assign = Object.assign || function(t) {
    for (var s, i = 1, n = arguments.length; i < n; i++) {
      s = arguments[i];
      for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
        t[p] = s[p];
    }
    return t;
  };
  return __assign.apply(this, arguments);
};
var __read2 = function(o, n) {
  var m = typeof Symbol === "function" && o[Symbol.iterator];
  if (!m) return o;
  var i = m.call(o), r, ar = [], e;
  try {
    while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
  } catch (error) {
    e = { error };
  } finally {
    try {
      if (r && !r.done && (m = i["return"])) m.call(i);
    } finally {
      if (e) throw e.error;
    }
  }
  return ar;
};
var __spreadArray = function(to, from) {
  for (var i = 0, il = from.length, j = to.length; i < il; i++, j++)
    to[j] = from[i];
  return to;
};
function simpleTransformation(isApplicable, annotation, transform, untransform) {
  return {
    isApplicable,
    annotation,
    transform,
    untransform
  };
}
var simpleRules = [
  simpleTransformation(isUndefined, "undefined", function() {
    return null;
  }, function() {
    return void 0;
  }),
  simpleTransformation(isBigint, "bigint", function(v) {
    return v.toString();
  }, function(v) {
    if (typeof BigInt !== "undefined") {
      return BigInt(v);
    }
    console.error("Please add a BigInt polyfill.");
    return v;
  }),
  simpleTransformation(isDate, "Date", function(v) {
    return v.toISOString();
  }, function(v) {
    return new Date(v);
  }),
  simpleTransformation(isError, "Error", function(v, superJson) {
    var baseError = {
      name: v.name,
      message: v.message
    };
    superJson.allowedErrorProps.forEach(function(prop) {
      baseError[prop] = v[prop];
    });
    return baseError;
  }, function(v, superJson) {
    var e = new Error(v.message);
    e.name = v.name;
    e.stack = v.stack;
    superJson.allowedErrorProps.forEach(function(prop) {
      e[prop] = v[prop];
    });
    return e;
  }),
  simpleTransformation(isRegExp, "regexp", function(v) {
    return "" + v;
  }, function(regex) {
    var body = regex.slice(1, regex.lastIndexOf("/"));
    var flags = regex.slice(regex.lastIndexOf("/") + 1);
    return new RegExp(body, flags);
  }),
  simpleTransformation(
    isSet,
    "set",
    // (sets only exist in es6+)
    // eslint-disable-next-line es5/no-es6-methods
    function(v) {
      return __spreadArray([], __read2(v.values()));
    },
    function(v) {
      return new Set(v);
    }
  ),
  simpleTransformation(isMap, "map", function(v) {
    return __spreadArray([], __read2(v.entries()));
  }, function(v) {
    return new Map(v);
  }),
  simpleTransformation(function(v) {
    return isNaNValue(v) || isInfinite(v);
  }, "number", function(v) {
    if (isNaNValue(v)) {
      return "NaN";
    }
    if (v > 0) {
      return "Infinity";
    } else {
      return "-Infinity";
    }
  }, Number),
  simpleTransformation(function(v) {
    return v === 0 && 1 / v === -Infinity;
  }, "number", function() {
    return "-0";
  }, Number),
  simpleTransformation(isURL, "URL", function(v) {
    return v.toString();
  }, function(v) {
    return new URL(v);
  })
];
function compositeTransformation(isApplicable, annotation, transform, untransform) {
  return {
    isApplicable,
    annotation,
    transform,
    untransform
  };
}
var symbolRule = compositeTransformation(function(s, superJson) {
  if (isSymbol(s)) {
    var isRegistered = !!superJson.symbolRegistry.getIdentifier(s);
    return isRegistered;
  }
  return false;
}, function(s, superJson) {
  var identifier = superJson.symbolRegistry.getIdentifier(s);
  return ["symbol", identifier];
}, function(v) {
  return v.description;
}, function(_, a, superJson) {
  var value = superJson.symbolRegistry.getValue(a[1]);
  if (!value) {
    throw new Error("Trying to deserialize unknown symbol");
  }
  return value;
});
var constructorToName = [
  Int8Array,
  Uint8Array,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
  Uint8ClampedArray
].reduce(function(obj, ctor) {
  obj[ctor.name] = ctor;
  return obj;
}, {});
var typedArrayRule = compositeTransformation(isTypedArray, function(v) {
  return ["typed-array", v.constructor.name];
}, function(v) {
  return __spreadArray([], __read2(v));
}, function(v, a) {
  var ctor = constructorToName[a[1]];
  if (!ctor) {
    throw new Error("Trying to deserialize unknown typed array");
  }
  return new ctor(v);
});
function isInstanceOfRegisteredClass(potentialClass, superJson) {
  if (potentialClass === null || potentialClass === void 0 ? void 0 : potentialClass.constructor) {
    var isRegistered = !!superJson.classRegistry.getIdentifier(potentialClass.constructor);
    return isRegistered;
  }
  return false;
}
var classRule = compositeTransformation(isInstanceOfRegisteredClass, function(clazz, superJson) {
  var identifier = superJson.classRegistry.getIdentifier(clazz.constructor);
  return ["class", identifier];
}, function(clazz, superJson) {
  var allowedProps = superJson.classRegistry.getAllowedProps(clazz.constructor);
  if (!allowedProps) {
    return __assign({}, clazz);
  }
  var result = {};
  allowedProps.forEach(function(prop) {
    result[prop] = clazz[prop];
  });
  return result;
}, function(v, a, superJson) {
  var clazz = superJson.classRegistry.getValue(a[1]);
  if (!clazz) {
    throw new Error("Trying to deserialize unknown class - check https://github.com/blitz-js/superjson/issues/116#issuecomment-773996564");
  }
  return Object.assign(Object.create(clazz.prototype), v);
});
var customRule = compositeTransformation(function(value, superJson) {
  return !!superJson.customTransformerRegistry.findApplicable(value);
}, function(value, superJson) {
  var transformer = superJson.customTransformerRegistry.findApplicable(value);
  return ["custom", transformer.name];
}, function(value, superJson) {
  var transformer = superJson.customTransformerRegistry.findApplicable(value);
  return transformer.serialize(value);
}, function(v, a, superJson) {
  var transformer = superJson.customTransformerRegistry.findByName(a[1]);
  if (!transformer) {
    throw new Error("Trying to deserialize unknown custom value");
  }
  return transformer.deserialize(v);
});
var compositeRules = [classRule, symbolRule, customRule, typedArrayRule];
var transformValue = function(value, superJson) {
  var applicableCompositeRule = findArr(compositeRules, function(rule) {
    return rule.isApplicable(value, superJson);
  });
  if (applicableCompositeRule) {
    return {
      value: applicableCompositeRule.transform(value, superJson),
      type: applicableCompositeRule.annotation(value, superJson)
    };
  }
  var applicableSimpleRule = findArr(simpleRules, function(rule) {
    return rule.isApplicable(value, superJson);
  });
  if (applicableSimpleRule) {
    return {
      value: applicableSimpleRule.transform(value, superJson),
      type: applicableSimpleRule.annotation
    };
  }
  return void 0;
};
var simpleRulesByAnnotation = {};
simpleRules.forEach(function(rule) {
  simpleRulesByAnnotation[rule.annotation] = rule;
});
var untransformValue = function(json, type, superJson) {
  if (isArray(type)) {
    switch (type[0]) {
      case "symbol":
        return symbolRule.untransform(json, type, superJson);
      case "class":
        return classRule.untransform(json, type, superJson);
      case "custom":
        return customRule.untransform(json, type, superJson);
      case "typed-array":
        return typedArrayRule.untransform(json, type, superJson);
      default:
        throw new Error("Unknown transformation: " + type);
    }
  } else {
    var transformation = simpleRulesByAnnotation[type];
    if (!transformation) {
      throw new Error("Unknown transformation: " + type);
    }
    return transformation.untransform(json, superJson);
  }
};

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/accessDeep.js
var getNthKey = function(value, n) {
  var keys = value.keys();
  while (n > 0) {
    keys.next();
    n--;
  }
  return keys.next().value;
};
function validatePath(path) {
  if (includes(path, "__proto__")) {
    throw new Error("__proto__ is not allowed as a property");
  }
  if (includes(path, "prototype")) {
    throw new Error("prototype is not allowed as a property");
  }
  if (includes(path, "constructor")) {
    throw new Error("constructor is not allowed as a property");
  }
}
var getDeep = function(object, path) {
  validatePath(path);
  for (var i = 0; i < path.length; i++) {
    var key = path[i];
    if (isSet(object)) {
      object = getNthKey(object, +key);
    } else if (isMap(object)) {
      var row = +key;
      var type = +path[++i] === 0 ? "key" : "value";
      var keyOfRow = getNthKey(object, row);
      switch (type) {
        case "key":
          object = keyOfRow;
          break;
        case "value":
          object = object.get(keyOfRow);
          break;
      }
    } else {
      object = object[key];
    }
  }
  return object;
};
var setDeep = function(object, path, mapper) {
  validatePath(path);
  if (path.length === 0) {
    return mapper(object);
  }
  var parent = object;
  for (var i = 0; i < path.length - 1; i++) {
    var key = path[i];
    if (isArray(parent)) {
      var index = +key;
      parent = parent[index];
    } else if (isPlainObject(parent)) {
      parent = parent[key];
    } else if (isSet(parent)) {
      var row = +key;
      parent = getNthKey(parent, row);
    } else if (isMap(parent)) {
      var isEnd = i === path.length - 2;
      if (isEnd) {
        break;
      }
      var row = +key;
      var type = +path[++i] === 0 ? "key" : "value";
      var keyOfRow = getNthKey(parent, row);
      switch (type) {
        case "key":
          parent = keyOfRow;
          break;
        case "value":
          parent = parent.get(keyOfRow);
          break;
      }
    }
  }
  var lastKey = path[path.length - 1];
  if (isArray(parent)) {
    parent[+lastKey] = mapper(parent[+lastKey]);
  } else if (isPlainObject(parent)) {
    parent[lastKey] = mapper(parent[lastKey]);
  }
  if (isSet(parent)) {
    var oldValue = getNthKey(parent, +lastKey);
    var newValue = mapper(oldValue);
    if (oldValue !== newValue) {
      parent["delete"](oldValue);
      parent.add(newValue);
    }
  }
  if (isMap(parent)) {
    var row = +path[path.length - 2];
    var keyToRow = getNthKey(parent, row);
    var type = +lastKey === 0 ? "key" : "value";
    switch (type) {
      case "key": {
        var newKey = mapper(keyToRow);
        parent.set(newKey, parent.get(keyToRow));
        if (newKey !== keyToRow) {
          parent["delete"](keyToRow);
        }
        break;
      }
      case "value": {
        parent.set(keyToRow, mapper(parent.get(keyToRow)));
        break;
      }
    }
  }
  return object;
};

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/plainer.js
var __read3 = function(o, n) {
  var m = typeof Symbol === "function" && o[Symbol.iterator];
  if (!m) return o;
  var i = m.call(o), r, ar = [], e;
  try {
    while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
  } catch (error) {
    e = { error };
  } finally {
    try {
      if (r && !r.done && (m = i["return"])) m.call(i);
    } finally {
      if (e) throw e.error;
    }
  }
  return ar;
};
var __spreadArray2 = function(to, from) {
  for (var i = 0, il = from.length, j = to.length; i < il; i++, j++)
    to[j] = from[i];
  return to;
};
function traverse(tree, walker2, origin) {
  if (origin === void 0) {
    origin = [];
  }
  if (!tree) {
    return;
  }
  if (!isArray(tree)) {
    forEach(tree, function(subtree, key) {
      return traverse(subtree, walker2, __spreadArray2(__spreadArray2([], __read3(origin)), __read3(parsePath(key))));
    });
    return;
  }
  var _a = __read3(tree, 2), nodeValue = _a[0], children = _a[1];
  if (children) {
    forEach(children, function(child, key) {
      traverse(child, walker2, __spreadArray2(__spreadArray2([], __read3(origin)), __read3(parsePath(key))));
    });
  }
  walker2(nodeValue, origin);
}
function applyValueAnnotations(plain, annotations, superJson) {
  traverse(annotations, function(type, path) {
    plain = setDeep(plain, path, function(v) {
      return untransformValue(v, type, superJson);
    });
  });
  return plain;
}
function applyReferentialEqualityAnnotations(plain, annotations) {
  function apply(identicalPaths, path) {
    var object = getDeep(plain, parsePath(path));
    identicalPaths.map(parsePath).forEach(function(identicalObjectPath) {
      plain = setDeep(plain, identicalObjectPath, function() {
        return object;
      });
    });
  }
  if (isArray(annotations)) {
    var _a = __read3(annotations, 2), root = _a[0], other = _a[1];
    root.forEach(function(identicalPath) {
      plain = setDeep(plain, parsePath(identicalPath), function() {
        return plain;
      });
    });
    if (other) {
      forEach(other, apply);
    }
  } else {
    forEach(annotations, apply);
  }
  return plain;
}
var isDeep = function(object, superJson) {
  return isPlainObject(object) || isArray(object) || isMap(object) || isSet(object) || isInstanceOfRegisteredClass(object, superJson);
};
function addIdentity(object, path, identities) {
  var existingSet = identities.get(object);
  if (existingSet) {
    existingSet.push(path);
  } else {
    identities.set(object, [path]);
  }
}
function generateReferentialEqualityAnnotations(identitites, dedupe) {
  var result = {};
  var rootEqualityPaths = void 0;
  identitites.forEach(function(paths) {
    if (paths.length <= 1) {
      return;
    }
    if (!dedupe) {
      paths = paths.map(function(path) {
        return path.map(String);
      }).sort(function(a, b) {
        return a.length - b.length;
      });
    }
    var _a = __read3(paths), representativePath = _a[0], identicalPaths = _a.slice(1);
    if (representativePath.length === 0) {
      rootEqualityPaths = identicalPaths.map(stringifyPath);
    } else {
      result[stringifyPath(representativePath)] = identicalPaths.map(stringifyPath);
    }
  });
  if (rootEqualityPaths) {
    if (isEmptyObject(result)) {
      return [rootEqualityPaths];
    } else {
      return [rootEqualityPaths, result];
    }
  } else {
    return isEmptyObject(result) ? void 0 : result;
  }
}
var walker = function(object, identities, superJson, dedupe, path, objectsInThisPath, seenObjects) {
  var _a;
  if (path === void 0) {
    path = [];
  }
  if (objectsInThisPath === void 0) {
    objectsInThisPath = [];
  }
  if (seenObjects === void 0) {
    seenObjects = /* @__PURE__ */ new Map();
  }
  var primitive = isPrimitive(object);
  if (!primitive) {
    addIdentity(object, path, identities);
    var seen = seenObjects.get(object);
    if (seen) {
      return dedupe ? {
        transformedValue: null
      } : seen;
    }
  }
  if (!isDeep(object, superJson)) {
    var transformed_1 = transformValue(object, superJson);
    var result_1 = transformed_1 ? {
      transformedValue: transformed_1.value,
      annotations: [transformed_1.type]
    } : {
      transformedValue: object
    };
    if (!primitive) {
      seenObjects.set(object, result_1);
    }
    return result_1;
  }
  if (includes(objectsInThisPath, object)) {
    return {
      transformedValue: null
    };
  }
  var transformationResult = transformValue(object, superJson);
  var transformed = (_a = transformationResult === null || transformationResult === void 0 ? void 0 : transformationResult.value) !== null && _a !== void 0 ? _a : object;
  var transformedValue = isArray(transformed) ? [] : {};
  var innerAnnotations = {};
  forEach(transformed, function(value, index) {
    var recursiveResult = walker(value, identities, superJson, dedupe, __spreadArray2(__spreadArray2([], __read3(path)), [index]), __spreadArray2(__spreadArray2([], __read3(objectsInThisPath)), [object]), seenObjects);
    transformedValue[index] = recursiveResult.transformedValue;
    if (isArray(recursiveResult.annotations)) {
      innerAnnotations[index] = recursiveResult.annotations;
    } else if (isPlainObject(recursiveResult.annotations)) {
      forEach(recursiveResult.annotations, function(tree, key) {
        innerAnnotations[escapeKey(index) + "." + key] = tree;
      });
    }
  });
  var result = isEmptyObject(innerAnnotations) ? {
    transformedValue,
    annotations: !!transformationResult ? [transformationResult.type] : void 0
  } : {
    transformedValue,
    annotations: !!transformationResult ? [transformationResult.type, innerAnnotations] : innerAnnotations
  };
  if (!primitive) {
    seenObjects.set(object, result);
  }
  return result;
};

// node_modules/.pnpm/is-what@4.1.16/node_modules/is-what/dist/index.js
function getType2(payload) {
  return Object.prototype.toString.call(payload).slice(8, -1);
}
function isArray2(payload) {
  return getType2(payload) === "Array";
}
function isPlainObject2(payload) {
  if (getType2(payload) !== "Object")
    return false;
  const prototype = Object.getPrototypeOf(payload);
  return !!prototype && prototype.constructor === Object && prototype === Object.prototype;
}
function isNull2(payload) {
  return getType2(payload) === "Null";
}
function isOneOf(a, b, c, d, e) {
  return (value) => a(value) || b(value) || !!c && c(value) || !!d && d(value) || !!e && e(value);
}
function isUndefined2(payload) {
  return getType2(payload) === "Undefined";
}
var isNullOrUndefined = isOneOf(isNull2, isUndefined2);

// node_modules/.pnpm/copy-anything@3.0.5/node_modules/copy-anything/dist/index.js
function assignProp(carry, key, newVal, originalObject, includeNonenumerable) {
  const propType = {}.propertyIsEnumerable.call(originalObject, key) ? "enumerable" : "nonenumerable";
  if (propType === "enumerable")
    carry[key] = newVal;
  if (includeNonenumerable && propType === "nonenumerable") {
    Object.defineProperty(carry, key, {
      value: newVal,
      enumerable: false,
      writable: true,
      configurable: true
    });
  }
}
function copy(target, options = {}) {
  if (isArray2(target)) {
    return target.map((item) => copy(item, options));
  }
  if (!isPlainObject2(target)) {
    return target;
  }
  const props = Object.getOwnPropertyNames(target);
  const symbols = Object.getOwnPropertySymbols(target);
  return [...props, ...symbols].reduce((carry, key) => {
    if (isArray2(options.props) && !options.props.includes(key)) {
      return carry;
    }
    const val = target[key];
    const newVal = copy(val, options);
    assignProp(carry, key, newVal, target, options.nonenumerable);
    return carry;
  }, {});
}

// node_modules/.pnpm/superjson@1.13.3/node_modules/superjson/dist/esm/index.js
var __assign2 = function() {
  __assign2 = Object.assign || function(t) {
    for (var s, i = 1, n = arguments.length; i < n; i++) {
      s = arguments[i];
      for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
        t[p] = s[p];
    }
    return t;
  };
  return __assign2.apply(this, arguments);
};
var __read4 = function(o, n) {
  var m = typeof Symbol === "function" && o[Symbol.iterator];
  if (!m) return o;
  var i = m.call(o), r, ar = [], e;
  try {
    while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
  } catch (error) {
    e = { error };
  } finally {
    try {
      if (r && !r.done && (m = i["return"])) m.call(i);
    } finally {
      if (e) throw e.error;
    }
  }
  return ar;
};
var __spreadArray3 = function(to, from) {
  for (var i = 0, il = from.length, j = to.length; i < il; i++, j++)
    to[j] = from[i];
  return to;
};
var SuperJSON = (
  /** @class */
  (function() {
    function SuperJSON2(_a) {
      var _b = _a === void 0 ? {} : _a, _c = _b.dedupe, dedupe = _c === void 0 ? false : _c;
      this.classRegistry = new ClassRegistry();
      this.symbolRegistry = new Registry(function(s) {
        var _a2;
        return (_a2 = s.description) !== null && _a2 !== void 0 ? _a2 : "";
      });
      this.customTransformerRegistry = new CustomTransformerRegistry();
      this.allowedErrorProps = [];
      this.dedupe = dedupe;
    }
    SuperJSON2.prototype.serialize = function(object) {
      var identities = /* @__PURE__ */ new Map();
      var output = walker(object, identities, this, this.dedupe);
      var res = {
        json: output.transformedValue
      };
      if (output.annotations) {
        res.meta = __assign2(__assign2({}, res.meta), { values: output.annotations });
      }
      var equalityAnnotations = generateReferentialEqualityAnnotations(identities, this.dedupe);
      if (equalityAnnotations) {
        res.meta = __assign2(__assign2({}, res.meta), { referentialEqualities: equalityAnnotations });
      }
      return res;
    };
    SuperJSON2.prototype.deserialize = function(payload) {
      var json = payload.json, meta = payload.meta;
      var result = copy(json);
      if (meta === null || meta === void 0 ? void 0 : meta.values) {
        result = applyValueAnnotations(result, meta.values, this);
      }
      if (meta === null || meta === void 0 ? void 0 : meta.referentialEqualities) {
        result = applyReferentialEqualityAnnotations(result, meta.referentialEqualities);
      }
      return result;
    };
    SuperJSON2.prototype.stringify = function(object) {
      return JSON.stringify(this.serialize(object));
    };
    SuperJSON2.prototype.parse = function(string) {
      return this.deserialize(JSON.parse(string));
    };
    SuperJSON2.prototype.registerClass = function(v, options) {
      this.classRegistry.register(v, options);
    };
    SuperJSON2.prototype.registerSymbol = function(v, identifier) {
      this.symbolRegistry.register(v, identifier);
    };
    SuperJSON2.prototype.registerCustom = function(transformer, name) {
      this.customTransformerRegistry.register(__assign2({ name }, transformer));
    };
    SuperJSON2.prototype.allowErrorProps = function() {
      var _a;
      var props = [];
      for (var _i = 0; _i < arguments.length; _i++) {
        props[_i] = arguments[_i];
      }
      (_a = this.allowedErrorProps).push.apply(_a, __spreadArray3([], __read4(props)));
    };
    SuperJSON2.defaultInstance = new SuperJSON2();
    SuperJSON2.serialize = SuperJSON2.defaultInstance.serialize.bind(SuperJSON2.defaultInstance);
    SuperJSON2.deserialize = SuperJSON2.defaultInstance.deserialize.bind(SuperJSON2.defaultInstance);
    SuperJSON2.stringify = SuperJSON2.defaultInstance.stringify.bind(SuperJSON2.defaultInstance);
    SuperJSON2.parse = SuperJSON2.defaultInstance.parse.bind(SuperJSON2.defaultInstance);
    SuperJSON2.registerClass = SuperJSON2.defaultInstance.registerClass.bind(SuperJSON2.defaultInstance);
    SuperJSON2.registerSymbol = SuperJSON2.defaultInstance.registerSymbol.bind(SuperJSON2.defaultInstance);
    SuperJSON2.registerCustom = SuperJSON2.defaultInstance.registerCustom.bind(SuperJSON2.defaultInstance);
    SuperJSON2.allowErrorProps = SuperJSON2.defaultInstance.allowErrorProps.bind(SuperJSON2.defaultInstance);
    return SuperJSON2;
  })()
);
var esm_default = SuperJSON;
var serialize = SuperJSON.serialize;
var deserialize = SuperJSON.deserialize;
var stringify = SuperJSON.stringify;
var parse = SuperJSON.parse;
var registerClass = SuperJSON.registerClass;
var registerCustom = SuperJSON.registerCustom;
var registerSymbol = SuperJSON.registerSymbol;
var allowErrorProps = SuperJSON.allowErrorProps;

// ../.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/seed-snapshot.json
var seed_snapshot_default = {
  systemTime: {
    serverTimeMs: 17967422765131309e-4,
    source: "internet",
    synchronizedAtMs: 1796742265062142e-3,
    providers: [
      "cloudflare",
      "google"
    ],
    serverTime: "2026-12-08T15:04:36.513Z",
    timeZone: "Africa/Cairo"
  },
  procedures: {
    "auth.me": {
      json: {
        id: 1,
        name: "\u0639\u0645\u0631 \u0623\u062D\u0645\u062F",
        username: "omar.student",
        email: "student@studyflow.local",
        phone: "+201012345678",
        role: "user",
        createdAt: "2026-12-08T09:37:47.000Z",
        lastSignedIn: "2026-12-08T15:04:37.000Z"
      },
      meta: {
        values: {
          createdAt: [
            "Date"
          ],
          lastSignedIn: [
            "Date"
          ]
        }
      }
    },
    "studentProfile.get": {
      json: {
        id: 1,
        userId: 1,
        studentName: "\u0639\u0645\u0631 \u0623\u062D\u0645\u062F",
        educationSystem: "baccalaureate",
        gradeYear: "\u0627\u0644\u0635\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0627\u0644\u062B\u0627\u0646\u0648\u064A \u2013 \u062F\u0641\u0639\u0629 2027",
        track: "\u0627\u0644\u0647\u0646\u062F\u0633\u0629 \u0648\u0639\u0644\u0648\u0645 \u0627\u0644\u062D\u0627\u0633\u0628",
        subjectsJson: '["\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629","\u0627\u0644\u062A\u0627\u0631\u064A\u062E","\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A"]',
        teacherSelectionsJson: '{"ARB_G2_BAC":"T_AR_MOHAMED_SALAH","ENG1_G2_BAC":"T_EN_MAHMOUD_RADWAN","HIS_G2_BAC":"T_HIS_AHMED_GHONIEM","PROG_AI_G2_BAC":"T_PROG_IMAD_SHARAF"}',
        selectionJson: '{"setupCoachmarkVersion":1,"packageVersion":"2026-11-21-no-design","systemId":"EG_BACCALAUREATE","academicYear":"2026/2027","gradeYear":"\u0627\u0644\u0635\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0627\u0644\u062B\u0627\u0646\u0648\u064A \u2013 \u062F\u0641\u0639\u0629 2027","gradeId":"G11_EQ_G2","trackId":"BAC_ENG_CS","electiveSubjectId":"PROG_AI_G2_BAC","subjectIds":["ARB_G2_BAC","ENG1_G2_BAC","HIS_G2_BAC","PROG_AI_G2_BAC"],"teacherChoices":{"ARB_G2_BAC":"T_AR_MOHAMED_SALAH","ENG1_G2_BAC":"T_EN_MAHMOUD_RADWAN","HIS_G2_BAC":"T_HIS_AHMED_GHONIEM","PROG_AI_G2_BAC":"T_PROG_IMAD_SHARAF"},"courseModes":{"ARB_G2_BAC":"online","ENG1_G2_BAC":"online","HIS_G2_BAC":"online","PROG_AI_G2_BAC":"online"},"teacherSchedules":{"ARB_G2_BAC":[{"dayOfWeek":6,"startTime":"17:00"},{"dayOfWeek":2,"startTime":"18:30"}],"ENG1_G2_BAC":[{"dayOfWeek":0,"startTime":"19:00"}],"HIS_G2_BAC":[{"dayOfWeek":3,"startTime":"17:30"}],"PROG_AI_G2_BAC":[{"dayOfWeek":4,"startTime":"20:00"}]},"teacherScheduleUnfixedSubjectIds":["PROG_AI_G2_BAC"],"teacherAccessRequirements":{"ARB_G2_BAC":"homework_and_exam","ENG1_G2_BAC":"homework_only","HIS_G2_BAC":"exam_only","PROG_AI_G2_BAC":"none"},"teacherHomeworkPolicy":{"ARB_G2_BAC":"yes","ENG1_G2_BAC":"yes","HIS_G2_BAC":"varies","PROG_AI_G2_BAC":"no"},"learningCourseProgress":{"ARB_G2_BAC":{"branches":{"ARB_NAHW":{"lastCompletedLessonId":"ARB_U1_N2","lessonStateModelVersion":1},"ARB_BALAGHA":{"lastCompletedLessonId":"ARB_C04_KHABARI_ENSHAEI","lessonStateModelVersion":1},"ARB_TEXTS":{"lastCompletedLessonId":"ARB_U1_L2","lessonStateModelVersion":1},"ARB_EXPRESSION":{"lastCompletedLessonId":"__NOT_STARTED__","lessonStateModelVersion":1}}},"ENG1_G2_BAC":{"branches":{"ENG1_G2_BAC:Living Well in a Complex World":{"lastCompletedLessonId":"ENG_U1_SEC_A_T2","lessonStateModelVersion":1}}},"HIS_G2_BAC":{"branches":{"HIS_G2_BAC:\u0645\u0635\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u0627\u0636\u064A \u0648\u0627\u0644\u062D\u0627\u0636\u0631":{"lastCompletedLessonId":"HIS_U1_L1","lessonStateModelVersion":1}}},"PROG_AI_G2_BAC":{"branches":{"PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639":{"lastCompletedLessonId":"PROG_1_2","lessonStateModelVersion":1}}}},"welcomeGuideCompletedAt":"2026-12-08T15:03:55.120Z","progressPickerGuideCompletedAt":"2026-12-08T15:03:55.120Z"}',
        backlogJson: '{"ARB_G2_BAC":2,"ENG1_G2_BAC":1}',
        obstacle: "\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629",
        completedAt: "2026-12-08T09:37:47.000Z",
        createdAt: "2026-12-08T09:37:47.000Z",
        updatedAt: "2026-12-08T15:03:55.000Z",
        subjects: [
          "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
          "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
          "\u0627\u0644\u062A\u0627\u0631\u064A\u062E",
          "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A"
        ],
        subjectIds: [
          "ARB_G2_BAC",
          "ENG1_G2_BAC",
          "HIS_G2_BAC",
          "PROG_AI_G2_BAC"
        ],
        teacherSelections: {
          ARB_G2_BAC: "T_AR_MOHAMED_SALAH",
          ENG1_G2_BAC: "T_EN_MAHMOUD_RADWAN",
          HIS_G2_BAC: "T_HIS_AHMED_GHONIEM",
          PROG_AI_G2_BAC: "T_PROG_IMAD_SHARAF"
        },
        selection: {
          setupCoachmarkVersion: 1,
          packageVersion: "2026-11-21-no-design",
          systemId: "EG_BACCALAUREATE",
          academicYear: "2026/2027",
          gradeYear: "\u0627\u0644\u0635\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0627\u0644\u062B\u0627\u0646\u0648\u064A \u2013 \u062F\u0641\u0639\u0629 2027",
          gradeId: "G11_EQ_G2",
          trackId: "BAC_ENG_CS",
          electiveSubjectId: "PROG_AI_G2_BAC",
          subjectIds: [
            "ARB_G2_BAC",
            "ENG1_G2_BAC",
            "HIS_G2_BAC",
            "PROG_AI_G2_BAC"
          ],
          teacherChoices: {
            ARB_G2_BAC: "T_AR_MOHAMED_SALAH",
            ENG1_G2_BAC: "T_EN_MAHMOUD_RADWAN",
            HIS_G2_BAC: "T_HIS_AHMED_GHONIEM",
            PROG_AI_G2_BAC: "T_PROG_IMAD_SHARAF"
          },
          courseModes: {
            ARB_G2_BAC: "online",
            ENG1_G2_BAC: "online",
            HIS_G2_BAC: "online",
            PROG_AI_G2_BAC: "online"
          },
          teacherSchedules: {
            ARB_G2_BAC: [
              {
                dayOfWeek: 6,
                startTime: "17:00"
              },
              {
                dayOfWeek: 2,
                startTime: "18:30"
              }
            ],
            ENG1_G2_BAC: [
              {
                dayOfWeek: 0,
                startTime: "19:00"
              }
            ],
            HIS_G2_BAC: [
              {
                dayOfWeek: 3,
                startTime: "17:30"
              }
            ],
            PROG_AI_G2_BAC: [
              {
                dayOfWeek: 4,
                startTime: "20:00"
              }
            ]
          },
          teacherScheduleUnfixedSubjectIds: [
            "PROG_AI_G2_BAC"
          ],
          teacherAccessRequirements: {
            ARB_G2_BAC: "homework_and_exam",
            ENG1_G2_BAC: "homework_only",
            HIS_G2_BAC: "exam_only",
            PROG_AI_G2_BAC: "none"
          },
          teacherHomeworkPolicy: {
            ARB_G2_BAC: "yes",
            ENG1_G2_BAC: "yes",
            HIS_G2_BAC: "varies",
            PROG_AI_G2_BAC: "no"
          },
          learningCourseProgress: {
            ARB_G2_BAC: {
              branches: {
                ARB_NAHW: {
                  lastCompletedLessonId: "ARB_U1_N2",
                  lessonStateModelVersion: 1
                },
                ARB_BALAGHA: {
                  lastCompletedLessonId: "ARB_C04_KHABARI_ENSHAEI",
                  lessonStateModelVersion: 1
                },
                ARB_TEXTS: {
                  lastCompletedLessonId: "ARB_U1_L2",
                  lessonStateModelVersion: 1
                },
                ARB_EXPRESSION: {
                  lastCompletedLessonId: "__NOT_STARTED__",
                  lessonStateModelVersion: 1
                }
              }
            },
            ENG1_G2_BAC: {
              branches: {
                "ENG1_G2_BAC:Living Well in a Complex World": {
                  lastCompletedLessonId: "ENG_U1_SEC_A_T2",
                  lessonStateModelVersion: 1
                }
              }
            },
            HIS_G2_BAC: {
              branches: {
                "HIS_G2_BAC:\u0645\u0635\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u0627\u0636\u064A \u0648\u0627\u0644\u062D\u0627\u0636\u0631": {
                  lastCompletedLessonId: "HIS_U1_L1",
                  lessonStateModelVersion: 1
                }
              }
            },
            PROG_AI_G2_BAC: {
              branches: {
                "PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639": {
                  lastCompletedLessonId: "PROG_1_2",
                  lessonStateModelVersion: 1
                }
              }
            }
          },
          welcomeGuideCompletedAt: "2026-12-08T15:03:55.120Z",
          progressPickerGuideCompletedAt: "2026-12-08T15:03:55.120Z",
          customTeacherNames: null,
          teacherProgressState: null,
          teacherFrontiers: null,
          subjectLessonProgress: null,
          sq3rProgress: {}
        },
        backlog: {
          ARB_G2_BAC: 2,
          ENG1_G2_BAC: 1
        }
      },
      meta: {
        values: {
          completedAt: [
            "Date"
          ],
          createdAt: [
            "Date"
          ],
          updatedAt: [
            "Date"
          ],
          "selection.customTeacherNames": [
            "undefined"
          ],
          "selection.teacherProgressState": [
            "undefined"
          ],
          "selection.teacherFrontiers": [
            "undefined"
          ],
          "selection.subjectLessonProgress": [
            "undefined"
          ]
        }
      }
    },
    "dashboard.summary": {
      json: {
        tasks: [
          {
            id: 6,
            userId: 1,
            goalId: 5,
            bookId: null,
            title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
            notes: "\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
            priority: "high",
            estimatedMinutes: null,
            status: "todo",
            dueAt: "2026-12-08T12:00:00.000Z",
            completedAt: null,
            createdAt: "2026-12-08T09:48:24.000Z",
            updatedAt: "2026-12-08T09:48:24.000Z"
          },
          {
            id: 1,
            userId: 1,
            goalId: 1,
            bookId: null,
            title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
            notes: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            priority: "high",
            estimatedMinutes: 45,
            status: "todo",
            dueAt: "2026-12-08T20:00:00.000Z",
            completedAt: null,
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 2,
            userId: 1,
            goalId: 1,
            bookId: null,
            title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
            notes: "\u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0639\u0644\u0649 Vocabulary \u0648Reading & Skills",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
            priority: "high",
            estimatedMinutes: 35,
            status: "todo",
            dueAt: "2026-12-08T20:00:00.000Z",
            completedAt: null,
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 7,
            userId: 1,
            goalId: null,
            bookId: null,
            title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
            notes: "\u0645\u0642\u062A\u0631\u062D \u062A\u0634\u063A\u064A\u0644\u064A \u0644\u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0645\u0629 \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0635\u064A\u0631\u0629 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0644\u0651\u0642\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646.",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            priority: "high",
            estimatedMinutes: 30,
            status: "todo",
            dueAt: "2026-12-09T09:37:48.000Z",
            completedAt: null,
            createdAt: "2026-12-08T09:49:00.000Z",
            updatedAt: "2026-12-08T09:49:00.000Z"
          },
          {
            id: 3,
            userId: 1,
            goalId: 1,
            bookId: null,
            title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
            notes: "\u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u062F\u0631\u0633 \u0644\u0644\u0627\u062E\u062A\u0628\u0627\u0631",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            priority: "medium",
            estimatedMinutes: 30,
            status: "todo",
            dueAt: "2026-12-09T19:00:00.000Z",
            completedAt: null,
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          }
        ],
        taskStats: {
          total: 6,
          completed: 1,
          remaining: 5
        },
        goalStats: {
          active: 7,
          total: 7
        },
        bookStats: {
          total: 0
        },
        goals: [
          {
            id: 1,
            userId: 1,
            parentGoalId: null,
            title: "\u0625\u0646\u0647\u0627\u0621 \u0648\u062D\u062F\u0629 \u0627\u0644\u0646\u062D\u0648 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629",
            description: "\u062A\u062B\u0628\u064A\u062A \u0627\u0644\u0641\u0647\u0645 \u0628\u0627\u0644\u062A\u062F\u0631\u064A\u0628\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0634\u0647\u0631\u064A",
            kind: "short",
            category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            color: "gold",
            targetDate: null,
            status: "active",
            sortOrder: 0,
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z",
            taskCount: 4,
            completedTaskCount: 1,
            progress: 25
          },
          {
            id: 2,
            userId: 1,
            parentGoalId: null,
            title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            description: "\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629.\n\n\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636 \u0633\u0627\u0639\u0627\u062A \u064A\u0648\u0645\u064A\u0629). \u0645\u0648\u0627\u062F \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628: \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629\u060C \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629\u060C \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A. \u0623\u064F\u062F\u0631\u062C\u062A \u0645\u062A\u0637\u0644\u0628\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 (\u0648\u0627\u062C\u0628/\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u062F\u0631\u0633) \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0646\u064A\u0629.\n\n\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u064A\u062D\u0633\u0628 \u0645\u062F\u0629 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0627\u0644\u062F\u0642\u0627\u0626\u0642\u060C \u0648\u064A\u062A\u0631\u0643 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u064B\u0627 \u064A\u0648\u0645\u064A\u064B\u0627 15% \u0644\u0644\u0637\u0648\u0627\u0631\u0626 \u0648\u0627\u0644\u062A\u0623\u062E\u064A\u0631. \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629 \u0644\u0627 \u062A\u062A\u062C\u0627\u0648\u0632 90 \u062F\u0642\u064A\u0642\u0629\u060C \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0635\u0639\u0628\u0629 \u0623\u0648 \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u062A\u062D\u0635\u0644 \u0639\u0644\u0649 \u064A\u0648\u0645 \u0645\u0633\u062A\u0642\u0644. \u0643\u0644 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u062F\u062E\u0644\u062A \u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u062E\u0637\u0629 \u062F\u0648\u0646 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0633\u0639\u0629 \u0627\u0644\u064A\u0648\u0645\u064A\u0629.\n\n\u0643\u0644 \u0645\u0647\u0645\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629 \u0645\u062D\u062F\u062F \u0628\u062D\u0633\u0628 \u0639\u062F\u062F \u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u062A\u064A \u064A\u0646\u0627\u0633\u0628\u0647\u0627 \u0625\u064A\u0642\u0627\u0639\u0643. \u0644\u0645 \u0646\u062D\u0648\u0644 \u0637\u0648\u0644 \u0623\u064A \u0641\u064A\u062F\u064A\u0648 \u0625\u0644\u0649 \u0633\u0627\u0639\u0627\u062A \u0645\u0630\u0627\u0643\u0631\u0629 \u0623\u0648 \u0645\u062F\u062F \u0645\u0641\u0631\u0648\u0636\u0629.",
            kind: "long",
            category: "\u062E\u0637\u0629 \u0645\u0630\u0627\u0643\u0631\u0629",
            color: "gold",
            targetDate: null,
            status: "active",
            sortOrder: -100,
            createdAt: "2026-12-08T09:46:56.000Z",
            updatedAt: "2026-12-08T09:46:56.000Z",
            taskCount: 0,
            completedTaskCount: 0,
            progress: 0
          },
          {
            id: 5,
            userId: 1,
            parentGoalId: 2,
            title: "\u0645\u0647\u0645\u0629: \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
            description: "\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.",
            kind: "short",
            category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
            color: "gold",
            targetDate: "2026-12-08T12:00:00.000Z",
            status: "active",
            sortOrder: 102,
            createdAt: "2026-12-08T09:46:56.000Z",
            updatedAt: "2026-12-08T09:48:24.000Z",
            taskCount: 1,
            completedTaskCount: 0,
            progress: 0
          },
          {
            id: 4,
            userId: 1,
            parentGoalId: 2,
            title: "\u0645\u0647\u0645\u0629: \u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
            description: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629",
            kind: "short",
            category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
            color: "gold",
            targetDate: "2026-12-08T20:00:00.000Z",
            status: "active",
            sortOrder: 101,
            createdAt: "2026-12-08T09:46:56.000Z",
            updatedAt: "2026-12-08T09:48:24.000Z",
            taskCount: 0,
            completedTaskCount: 0,
            progress: 0
          }
        ],
        books: [],
        routines: [],
        routineStats: {
          total: 0,
          completed: 0
        },
        events: [
          {
            id: "task-1",
            title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
            type: "task",
            startAt: "2026-12-08T20:00:00.000Z",
            endAt: null,
            allDay: true,
            color: "rose",
            source: "task",
            completed: false,
            priority: "high"
          },
          {
            id: "task-2",
            title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
            type: "task",
            startAt: "2026-12-08T20:00:00.000Z",
            endAt: null,
            allDay: true,
            color: "rose",
            source: "task",
            completed: false,
            priority: "high"
          },
          {
            id: "task-4",
            title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]",
            type: "task",
            startAt: "2026-12-08T20:00:00.000Z",
            endAt: null,
            allDay: true,
            color: "sky",
            source: "task",
            completed: true,
            priority: "low"
          },
          {
            id: "task-7",
            title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
            type: "task",
            startAt: "2026-12-09T09:37:48.000Z",
            endAt: null,
            allDay: true,
            color: "rose",
            source: "task",
            completed: false,
            priority: "high"
          },
          {
            id: "task-3",
            title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
            type: "task",
            startAt: "2026-12-09T19:00:00.000Z",
            endAt: null,
            allDay: true,
            color: "amber",
            source: "task",
            completed: false,
            priority: "medium"
          },
          {
            id: "event-1",
            title: "\u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0627\u0644\u0634\u0647\u0631\u064A \u2014 \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629",
            type: "event",
            startAt: "2026-12-13T08:00:00.000Z",
            endAt: "2026-12-13T09:30:00.000Z",
            allDay: false,
            color: "gold",
            source: "event"
          }
        ]
      },
      meta: {
        values: {
          "tasks.0.dueAt": [
            "Date"
          ],
          "tasks.0.createdAt": [
            "Date"
          ],
          "tasks.0.updatedAt": [
            "Date"
          ],
          "tasks.1.dueAt": [
            "Date"
          ],
          "tasks.1.createdAt": [
            "Date"
          ],
          "tasks.1.updatedAt": [
            "Date"
          ],
          "tasks.2.dueAt": [
            "Date"
          ],
          "tasks.2.createdAt": [
            "Date"
          ],
          "tasks.2.updatedAt": [
            "Date"
          ],
          "tasks.3.dueAt": [
            "Date"
          ],
          "tasks.3.createdAt": [
            "Date"
          ],
          "tasks.3.updatedAt": [
            "Date"
          ],
          "tasks.4.dueAt": [
            "Date"
          ],
          "tasks.4.createdAt": [
            "Date"
          ],
          "tasks.4.updatedAt": [
            "Date"
          ],
          "goals.0.createdAt": [
            "Date"
          ],
          "goals.0.updatedAt": [
            "Date"
          ],
          "goals.1.createdAt": [
            "Date"
          ],
          "goals.1.updatedAt": [
            "Date"
          ],
          "goals.2.targetDate": [
            "Date"
          ],
          "goals.2.createdAt": [
            "Date"
          ],
          "goals.2.updatedAt": [
            "Date"
          ],
          "goals.3.targetDate": [
            "Date"
          ],
          "goals.3.createdAt": [
            "Date"
          ],
          "goals.3.updatedAt": [
            "Date"
          ],
          "events.0.startAt": [
            "Date"
          ],
          "events.1.startAt": [
            "Date"
          ],
          "events.2.startAt": [
            "Date"
          ],
          "events.3.startAt": [
            "Date"
          ],
          "events.4.startAt": [
            "Date"
          ],
          "events.5.startAt": [
            "Date"
          ],
          "events.5.endAt": [
            "Date"
          ]
        }
      }
    },
    "dashboard.analytics": {
      json: {
        generatedAt: "2026-12-08T15:04:37.508Z",
        timeZone: "UTC",
        disclaimer: "\u062A\u0639\u0631\u0636 \u0627\u0644\u0641\u062A\u0631\u0627\u062A \u0639\u062F\u062F \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062A\u064A \u0633\u064F\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u0627 \u062E\u0644\u0627\u0644\u0647\u0627. \u0627\u0644\u062A\u0642\u062F\u0645 \u062D\u0633\u0628 \u0627\u0644\u0645\u0627\u062F\u0629 \u064A\u0639\u0631\u0636 \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0644\u0644\u0645\u0647\u0627\u0645\u060C \u0648\u0644\u0627 \u064A\u0642\u064A\u0633 \u0627\u0644\u0625\u062A\u0642\u0627\u0646 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A.",
        periods: {
          daily: {
            completed: 0
          },
          weekly: {
            completed: 0
          },
          monthly: {
            completed: 0
          }
        },
        subjects: [
          {
            name: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            total: 3,
            completed: 0,
            overdue: 0,
            rate: 0
          },
          {
            name: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
            total: 1,
            completed: 0,
            overdue: 1,
            rate: 0
          },
          {
            name: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
            total: 1,
            completed: 0,
            overdue: 0,
            rate: 0
          },
          {
            name: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
            total: 1,
            completed: 1,
            overdue: 0,
            rate: 100
          }
        ]
      }
    },
    "tasks.list": {
      json: [
        {
          id: 6,
          userId: 1,
          goalId: 5,
          bookId: null,
          title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
          notes: "\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
          priority: "high",
          estimatedMinutes: null,
          status: "todo",
          dueAt: "2026-12-08T12:00:00.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:48:24.000Z",
          updatedAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 1,
          userId: 1,
          goalId: 1,
          bookId: null,
          title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
          notes: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
          priority: "high",
          estimatedMinutes: 45,
          status: "todo",
          dueAt: "2026-12-08T20:00:00.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z"
        },
        {
          id: 2,
          userId: 1,
          goalId: 1,
          bookId: null,
          title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
          notes: "\u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0639\u0644\u0649 Vocabulary \u0648Reading & Skills",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
          priority: "high",
          estimatedMinutes: 35,
          status: "todo",
          dueAt: "2026-12-08T20:00:00.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z"
        },
        {
          id: 7,
          userId: 1,
          goalId: null,
          bookId: null,
          title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
          notes: "\u0645\u0642\u062A\u0631\u062D \u062A\u0634\u063A\u064A\u0644\u064A \u0644\u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0645\u0629 \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0635\u064A\u0631\u0629 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0644\u0651\u0642\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646.",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
          priority: "high",
          estimatedMinutes: 30,
          status: "todo",
          dueAt: "2026-12-09T09:37:48.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:49:00.000Z",
          updatedAt: "2026-12-08T09:49:00.000Z"
        },
        {
          id: 3,
          userId: 1,
          goalId: 1,
          bookId: null,
          title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
          notes: "\u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u062F\u0631\u0633 \u0644\u0644\u0627\u062E\u062A\u0628\u0627\u0631",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
          priority: "medium",
          estimatedMinutes: 30,
          status: "todo",
          dueAt: "2026-12-09T19:00:00.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z"
        },
        {
          id: 4,
          userId: 1,
          goalId: 1,
          bookId: null,
          title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]",
          notes: "\u062A\u0645 \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0645\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642",
          category: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
          priority: "low",
          estimatedMinutes: 25,
          status: "done",
          dueAt: "2026-12-08T20:00:00.000Z",
          completedAt: null,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z"
        }
      ],
      meta: {
        values: {
          "0.dueAt": [
            "Date"
          ],
          "0.createdAt": [
            "Date"
          ],
          "0.updatedAt": [
            "Date"
          ],
          "1.dueAt": [
            "Date"
          ],
          "1.createdAt": [
            "Date"
          ],
          "1.updatedAt": [
            "Date"
          ],
          "2.dueAt": [
            "Date"
          ],
          "2.createdAt": [
            "Date"
          ],
          "2.updatedAt": [
            "Date"
          ],
          "3.dueAt": [
            "Date"
          ],
          "3.createdAt": [
            "Date"
          ],
          "3.updatedAt": [
            "Date"
          ],
          "4.dueAt": [
            "Date"
          ],
          "4.createdAt": [
            "Date"
          ],
          "4.updatedAt": [
            "Date"
          ],
          "5.dueAt": [
            "Date"
          ],
          "5.createdAt": [
            "Date"
          ],
          "5.updatedAt": [
            "Date"
          ]
        }
      }
    },
    "goals.list": {
      json: [
        {
          id: 1,
          userId: 1,
          parentGoalId: null,
          title: "\u0625\u0646\u0647\u0627\u0621 \u0648\u062D\u062F\u0629 \u0627\u0644\u0646\u062D\u0648 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629",
          description: "\u062A\u062B\u0628\u064A\u062A \u0627\u0644\u0641\u0647\u0645 \u0628\u0627\u0644\u062A\u062F\u0631\u064A\u0628\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u062A\u0642\u064A\u064A\u0645 \u0627\u0644\u0634\u0647\u0631\u064A",
          kind: "short",
          category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
          color: "gold",
          targetDate: null,
          status: "active",
          sortOrder: 0,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z",
          taskCount: 4,
          completedTaskCount: 1,
          progress: 25
        },
        {
          id: 2,
          userId: 1,
          parentGoalId: null,
          title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
          description: "\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629.\n\n\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636 \u0633\u0627\u0639\u0627\u062A \u064A\u0648\u0645\u064A\u0629). \u0645\u0648\u0627\u062F \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628: \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629\u060C \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629\u060C \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A. \u0623\u064F\u062F\u0631\u062C\u062A \u0645\u062A\u0637\u0644\u0628\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 (\u0648\u0627\u062C\u0628/\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u062F\u0631\u0633) \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0646\u064A\u0629.\n\n\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u064A\u062D\u0633\u0628 \u0645\u062F\u0629 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0627\u0644\u062F\u0642\u0627\u0626\u0642\u060C \u0648\u064A\u062A\u0631\u0643 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u064B\u0627 \u064A\u0648\u0645\u064A\u064B\u0627 15% \u0644\u0644\u0637\u0648\u0627\u0631\u0626 \u0648\u0627\u0644\u062A\u0623\u062E\u064A\u0631. \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629 \u0644\u0627 \u062A\u062A\u062C\u0627\u0648\u0632 90 \u062F\u0642\u064A\u0642\u0629\u060C \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0635\u0639\u0628\u0629 \u0623\u0648 \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u062A\u062D\u0635\u0644 \u0639\u0644\u0649 \u064A\u0648\u0645 \u0645\u0633\u062A\u0642\u0644. \u0643\u0644 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u062F\u062E\u0644\u062A \u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u062E\u0637\u0629 \u062F\u0648\u0646 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0633\u0639\u0629 \u0627\u0644\u064A\u0648\u0645\u064A\u0629.\n\n\u0643\u0644 \u0645\u0647\u0645\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629 \u0645\u062D\u062F\u062F \u0628\u062D\u0633\u0628 \u0639\u062F\u062F \u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u062A\u064A \u064A\u0646\u0627\u0633\u0628\u0647\u0627 \u0625\u064A\u0642\u0627\u0639\u0643. \u0644\u0645 \u0646\u062D\u0648\u0644 \u0637\u0648\u0644 \u0623\u064A \u0641\u064A\u062F\u064A\u0648 \u0625\u0644\u0649 \u0633\u0627\u0639\u0627\u062A \u0645\u0630\u0627\u0643\u0631\u0629 \u0623\u0648 \u0645\u062F\u062F \u0645\u0641\u0631\u0648\u0636\u0629.",
          kind: "long",
          category: "\u062E\u0637\u0629 \u0645\u0630\u0627\u0643\u0631\u0629",
          color: "gold",
          targetDate: null,
          status: "active",
          sortOrder: -100,
          createdAt: "2026-12-08T09:46:56.000Z",
          updatedAt: "2026-12-08T09:46:56.000Z",
          taskCount: 0,
          completedTaskCount: 0,
          progress: 0
        },
        {
          id: 5,
          userId: 1,
          parentGoalId: 2,
          title: "\u0645\u0647\u0645\u0629: \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
          description: "\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.",
          kind: "short",
          category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
          color: "gold",
          targetDate: "2026-12-08T12:00:00.000Z",
          status: "active",
          sortOrder: 102,
          createdAt: "2026-12-08T09:46:56.000Z",
          updatedAt: "2026-12-08T09:48:24.000Z",
          taskCount: 1,
          completedTaskCount: 0,
          progress: 0
        },
        {
          id: 4,
          userId: 1,
          parentGoalId: 2,
          title: "\u0645\u0647\u0645\u0629: \u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
          description: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629",
          kind: "short",
          category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
          color: "gold",
          targetDate: "2026-12-08T20:00:00.000Z",
          status: "active",
          sortOrder: 101,
          createdAt: "2026-12-08T09:46:56.000Z",
          updatedAt: "2026-12-08T09:48:24.000Z",
          taskCount: 0,
          completedTaskCount: 0,
          progress: 0
        },
        {
          id: 7,
          userId: 1,
          parentGoalId: 2,
          title: "\u0645\u0647\u0645\u0629: \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
          description: "\u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0639\u0644\u0649 Vocabulary \u0648Reading & Skills",
          kind: "short",
          category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
          color: "gold",
          targetDate: "2026-12-08T20:00:00.000Z",
          status: "active",
          sortOrder: 104,
          createdAt: "2026-12-08T09:50:02.000Z",
          updatedAt: "2026-12-08T09:50:02.000Z",
          taskCount: 0,
          completedTaskCount: 0,
          progress: 0
        },
        {
          id: 6,
          userId: 1,
          parentGoalId: 2,
          title: "\u0645\u0647\u0645\u0629: \u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
          description: "\u0645\u0642\u062A\u0631\u062D \u062A\u0634\u063A\u064A\u0644\u064A \u0644\u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0645\u0629 \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0635\u064A\u0631\u0629 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0644\u0651\u0642\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646.",
          kind: "short",
          category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
          color: "gold",
          targetDate: "2026-12-09T09:37:48.000Z",
          status: "active",
          sortOrder: 103,
          createdAt: "2026-12-08T09:46:56.000Z",
          updatedAt: "2026-12-08T09:50:02.000Z",
          taskCount: 0,
          completedTaskCount: 0,
          progress: 0
        },
        {
          id: 3,
          userId: 1,
          parentGoalId: 2,
          title: "\u0645\u0647\u0645\u0629: \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
          description: "\u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u062F\u0631\u0633 \u0644\u0644\u0627\u062E\u062A\u0628\u0627\u0631",
          kind: "short",
          category: "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
          color: "gold",
          targetDate: "2026-12-09T19:00:00.000Z",
          status: "active",
          sortOrder: 100,
          createdAt: "2026-12-08T09:46:56.000Z",
          updatedAt: "2026-12-08T09:46:56.000Z",
          taskCount: 0,
          completedTaskCount: 0,
          progress: 0
        }
      ],
      meta: {
        values: {
          "0.createdAt": [
            "Date"
          ],
          "0.updatedAt": [
            "Date"
          ],
          "1.createdAt": [
            "Date"
          ],
          "1.updatedAt": [
            "Date"
          ],
          "2.targetDate": [
            "Date"
          ],
          "2.createdAt": [
            "Date"
          ],
          "2.updatedAt": [
            "Date"
          ],
          "3.targetDate": [
            "Date"
          ],
          "3.createdAt": [
            "Date"
          ],
          "3.updatedAt": [
            "Date"
          ],
          "4.targetDate": [
            "Date"
          ],
          "4.createdAt": [
            "Date"
          ],
          "4.updatedAt": [
            "Date"
          ],
          "5.targetDate": [
            "Date"
          ],
          "5.createdAt": [
            "Date"
          ],
          "5.updatedAt": [
            "Date"
          ],
          "6.targetDate": [
            "Date"
          ],
          "6.createdAt": [
            "Date"
          ],
          "6.updatedAt": [
            "Date"
          ]
        }
      }
    },
    "routines.list": {
      json: []
    },
    "calendar.list": {
      json: [
        {
          id: "task-6",
          title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
          type: "task",
          startAt: "2026-12-08T12:00:00.000Z",
          endAt: null,
          allDay: true,
          color: "rose",
          source: "task",
          completed: false,
          priority: "high"
        },
        {
          id: "task-1",
          title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
          type: "task",
          startAt: "2026-12-08T20:00:00.000Z",
          endAt: null,
          allDay: true,
          color: "rose",
          source: "task",
          completed: false,
          priority: "high"
        },
        {
          id: "task-2",
          title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
          type: "task",
          startAt: "2026-12-08T20:00:00.000Z",
          endAt: null,
          allDay: true,
          color: "rose",
          source: "task",
          completed: false,
          priority: "high"
        },
        {
          id: "task-4",
          title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]",
          type: "task",
          startAt: "2026-12-08T20:00:00.000Z",
          endAt: null,
          allDay: true,
          color: "sky",
          source: "task",
          completed: true,
          priority: "low"
        },
        {
          id: "task-7",
          title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
          type: "task",
          startAt: "2026-12-09T09:37:48.000Z",
          endAt: null,
          allDay: true,
          color: "rose",
          source: "task",
          completed: false,
          priority: "high"
        },
        {
          id: "task-3",
          title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
          type: "task",
          startAt: "2026-12-09T19:00:00.000Z",
          endAt: null,
          allDay: true,
          color: "amber",
          source: "task",
          completed: false,
          priority: "medium"
        },
        {
          id: "event-1",
          title: "\u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0627\u0644\u0634\u0647\u0631\u064A \u2014 \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629",
          type: "event",
          startAt: "2026-12-13T08:00:00.000Z",
          endAt: "2026-12-13T09:30:00.000Z",
          allDay: false,
          color: "gold",
          source: "event"
        }
      ],
      meta: {
        values: {
          "0.startAt": [
            "Date"
          ],
          "1.startAt": [
            "Date"
          ],
          "2.startAt": [
            "Date"
          ],
          "3.startAt": [
            "Date"
          ],
          "4.startAt": [
            "Date"
          ],
          "5.startAt": [
            "Date"
          ],
          "6.startAt": [
            "Date"
          ],
          "6.endAt": [
            "Date"
          ]
        }
      }
    },
    "books.list": {
      json: []
    },
    "learning.get": {
      json: {
        backlog: {
          ARB_G2_BAC: 2,
          ENG1_G2_BAC: 1
        },
        obstacle: "\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629",
        courseProgress: {
          ARB_G2_BAC: {
            branches: {
              ARB_NAHW: {
                lastCompletedLessonId: "ARB_U1_N2",
                lessonStateModelVersion: 1
              },
              ARB_BALAGHA: {
                lastCompletedLessonId: "ARB_C04_KHABARI_ENSHAEI",
                lessonStateModelVersion: 1
              },
              ARB_TEXTS: {
                lastCompletedLessonId: "ARB_U1_L2",
                lessonStateModelVersion: 1
              },
              ARB_EXPRESSION: {
                lastCompletedLessonId: "__NOT_STARTED__",
                lessonStateModelVersion: 1
              }
            }
          },
          ENG1_G2_BAC: {
            branches: {
              "ENG1_G2_BAC:Living Well in a Complex World": {
                lastCompletedLessonId: "ENG_U1_SEC_A_T2",
                lessonStateModelVersion: 1
              }
            }
          },
          HIS_G2_BAC: {
            branches: {
              "HIS_G2_BAC:\u0645\u0635\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u0627\u0636\u064A \u0648\u0627\u0644\u062D\u0627\u0636\u0631": {
                lastCompletedLessonId: "HIS_U1_L1",
                lessonStateModelVersion: 1
              }
            }
          },
          PROG_AI_G2_BAC: {
            branches: {
              "PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639": {
                lastCompletedLessonId: "PROG_1_2",
                lessonStateModelVersion: 1
              }
            }
          }
        },
        gapBySubject: {
          ARB_G2_BAC: {
            referenceSource: "unavailable",
            referenceFrontierId: null,
            referenceFrontierTitle: null,
            studentFrontierId: null,
            studentFrontierTitle: null,
            referencePosition: null,
            studentPosition: null,
            gapCount: null,
            aheadCount: null,
            status: "reference_missing"
          },
          ENG1_G2_BAC: {
            referenceSource: "unavailable",
            referenceFrontierId: null,
            referenceFrontierTitle: null,
            studentFrontierId: null,
            studentFrontierTitle: null,
            referencePosition: null,
            studentPosition: null,
            gapCount: null,
            aheadCount: null,
            status: "reference_missing"
          },
          HIS_G2_BAC: {
            referenceSource: "unavailable",
            referenceFrontierId: null,
            referenceFrontierTitle: null,
            studentFrontierId: null,
            studentFrontierTitle: null,
            referencePosition: null,
            studentPosition: null,
            gapCount: null,
            aheadCount: null,
            status: "reference_missing"
          },
          PROG_AI_G2_BAC: {
            referenceSource: "unavailable",
            referenceFrontierId: null,
            referenceFrontierTitle: null,
            studentFrontierId: null,
            studentFrontierTitle: null,
            referencePosition: null,
            studentPosition: null,
            gapCount: null,
            aheadCount: null,
            status: "reference_missing"
          }
        },
        gapByBranch: {
          ARB_G2_BAC: {
            ARB_NAHW: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "ARB_U1_N3",
              studentFrontierTitle: "\u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u062E\u0645\u0633\u0629",
              referencePosition: null,
              studentPosition: 1,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_BALAGHA: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "ARB_C04_KHABARI_ENSHAEI",
              studentFrontierTitle: "\u0627\u0644\u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u062E\u0628\u0631\u064A \u0648\u0627\u0644\u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u0625\u0646\u0634\u0627\u0626\u064A",
              referencePosition: null,
              studentPosition: 1,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_READING: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_TEXTS: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "ARB_U1_L2",
              studentFrontierTitle: "\u0627\u0644\u062E\u0644\u0642 \u062C\u0648\u0647\u0631 \u0627\u0644\u0641\u0636\u064A\u0644\u0629",
              referencePosition: null,
              studentPosition: 1,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_EXPRESSION: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "__NOT_STARTED__",
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: 0,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_SPELLING: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ARB_LITERATURE: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            }
          },
          ENG1_G2_BAC: {
            ENG_VOCABULARY: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ENG_GRAMMAR: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ENG_TEXTBOOK: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            },
            ENG_STORY: {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: null,
              studentFrontierTitle: null,
              referencePosition: null,
              studentPosition: null,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            }
          },
          HIS_G2_BAC: {
            "HIS_G2_BAC:FULL": {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "HIS_U1_L1",
              studentFrontierTitle: "\u0628\u0646\u0627\u0621 \u0627\u0644\u062F\u0648\u0644\u0629 \u0627\u0644\u0645\u0635\u0631\u064A\u0629 \u0648\u0627\u0633\u062A\u0645\u0631\u0627\u0631\u0647\u0627 \u0639\u0628\u0631 \u0627\u0644\u062A\u0627\u0631\u064A\u062E",
              referencePosition: null,
              studentPosition: 1,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            }
          },
          PROG_AI_G2_BAC: {
            "PROG_AI_G2_BAC:FULL": {
              referenceSource: "unavailable",
              referenceFrontierId: null,
              referenceFrontierTitle: null,
              studentFrontierId: "PROG_1_2",
              studentFrontierTitle: "\u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
              referencePosition: null,
              studentPosition: 2,
              gapCount: null,
              aheadCount: null,
              status: "reference_missing"
            }
          }
        },
        lessonStateByBranch: {
          ARB_G2_BAC: {
            ARB_NAHW: {
              total: 5,
              notRecorded: 0,
              notWatched: 4,
              watchedOnly: 1,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_U1_N3: "watched_only",
                ARB_U2_N3: "not_watched",
                ARB_U3_N1_NAAT: "not_watched",
                ARB_U3_N1_BADAL: "not_watched",
                ARB_U3_N2: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 1
            },
            ARB_BALAGHA: {
              total: 4,
              notRecorded: 0,
              notWatched: 3,
              watchedOnly: 1,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_C04_KHABARI_ENSHAEI: "watched_only",
                ARB_C11_FIGURE: "not_watched",
                ARB_C18_IJAZ: "not_watched",
                ARB_C19_ITNAB: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 1
            },
            ARB_READING: {
              total: 10,
              notRecorded: 10,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_U1_L1: "not_recorded",
                ARB_U2_L1: "not_recorded",
                ARB_U3_L1: "not_recorded",
                ARB_U3_L2: "not_recorded",
                ARB_U4_L1: "not_recorded",
                ARB_U4_L2: "not_recorded",
                ARB_U5_L1: "not_recorded",
                ARB_U5_L2: "not_recorded",
                ARB_U6_L1: "not_recorded",
                ARB_U6_L2: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            },
            ARB_TEXTS: {
              total: 8,
              notRecorded: 0,
              notWatched: 7,
              watchedOnly: 1,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_U1_L2: "watched_only",
                ARB_U1_L3: "not_watched",
                ARB_U2_L2: "not_watched",
                ARB_U2_L3: "not_watched",
                ARB_U3_L3: "not_watched",
                ARB_U4_L3: "not_watched",
                ARB_U5_L3: "not_watched",
                ARB_U6_L3: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 1
            },
            ARB_EXPRESSION: {
              total: 14,
              notRecorded: 0,
              notWatched: 14,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_EXP_U1_SHORT_POSITION: "not_watched",
                ARB_EXP_U1_DIALOGUE: "not_watched",
                ARB_EXP_U2_SHORT_STORY: "not_watched",
                ARB_EXP_U2_SUMMARY_REWRITE: "not_watched",
                ARB_EXP_U2_POSITION: "not_watched",
                ARB_EXP_U2_ORAL_PRESENTATION: "not_watched",
                ARB_EXP_U2_ANALYTICAL_PARAGRAPH: "not_watched",
                ARB_C03_HIJJAGI: "not_watched",
                ARB_C10_ARGUMENT_PARA: "not_watched",
                ARB_EXP_U1_POSITION_WRITE: "not_watched",
                ARB_EXP_U1_INFO_PARAGRAPH: "not_watched",
                ARB_EXP_U1_INTERVIEW: "not_watched",
                ARB_EXP_U1_CRITICAL_PARAGRAPH: "not_watched",
                ARB_EXP_U1_OPINION_PARAGRAPH: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 1
            },
            ARB_SPELLING: {
              total: 3,
              notRecorded: 3,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_C09_TAA_MARBUTA: "not_recorded",
                ARB_SPELL_U2_MIDDLE_HAMZA: "not_recorded",
                ARB_C20_HAMZA: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            },
            ARB_LITERATURE: {
              total: 12,
              notRecorded: 12,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ARB_C12_STORY1: "not_recorded",
                ARB_C16_STORY2: "not_recorded",
                ARB_C22_STORY3: "not_recorded",
                ARB_C23_STORY4: "not_recorded",
                ARB_C24_STORY5: "not_recorded",
                ARB_C25_STORY6: "not_recorded",
                ARB_C26_STORY7: "not_recorded",
                ARB_C27_STORY8: "not_recorded",
                ARB_C28_STORY9: "not_recorded",
                ARB_C29_STORY10: "not_recorded",
                ARB_LITERATURE_CRITICISM_TERMS: "not_recorded",
                ARB_LITERATURE_GENERAL_EXERCISES: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            }
          },
          ENG1_G2_BAC: {
            ENG_VOCABULARY: {
              total: 10,
              notRecorded: 10,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ENG_VOCABULARY_U1: "not_recorded",
                ENG_VOCABULARY_U2: "not_recorded",
                ENG_VOCABULARY_U3: "not_recorded",
                ENG_VOCABULARY_U4: "not_recorded",
                ENG_VOCABULARY_U5: "not_recorded",
                ENG_VOCABULARY_U6: "not_recorded",
                ENG_VOCABULARY_U7: "not_recorded",
                ENG_VOCABULARY_U8: "not_recorded",
                ENG_VOCABULARY_U9: "not_recorded",
                ENG_VOCABULARY_U10: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            },
            ENG_GRAMMAR: {
              total: 21,
              notRecorded: 21,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ENG_GRAMMAR_U1: "not_recorded",
                ENG_GRAMMAR_U1_2: "not_recorded",
                ENG_GRAMMAR_U2: "not_recorded",
                ENG_GRAMMAR_U2_2: "not_recorded",
                ENG_GRAMMAR_U3: "not_recorded",
                ENG_GRAMMAR_U3_2: "not_recorded",
                ENG_GRAMMAR_U3_3: "not_recorded",
                ENG_GRAMMAR_U4: "not_recorded",
                ENG_GRAMMAR_U4_2: "not_recorded",
                ENG_GRAMMAR_U4_3: "not_recorded",
                ENG_GRAMMAR_U5: "not_recorded",
                ENG_GRAMMAR_U5_2: "not_recorded",
                ENG_GRAMMAR_U5_3: "not_recorded",
                ENG_GRAMMAR_U6: "not_recorded",
                ENG_GRAMMAR_U7: "not_recorded",
                ENG_GRAMMAR_U8: "not_recorded",
                ENG_GRAMMAR_U8_2: "not_recorded",
                ENG_GRAMMAR_U9: "not_recorded",
                ENG_GRAMMAR_U9_2: "not_recorded",
                ENG_GRAMMAR_U10: "not_recorded",
                ENG_GRAMMAR_U10_2: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            },
            ENG_TEXTBOOK: {
              total: 40,
              notRecorded: 40,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ENG_U1_SEC_A_T1: "not_recorded",
                ENG_U1_SEC_A_T2: "not_recorded",
                ENG_U1_SEC_B_T1: "not_recorded",
                ENG_U1_SEC_B_T2: "not_recorded",
                ENG_U2_SEC_A_T1: "not_recorded",
                ENG_U2_SEC_A_T2: "not_recorded",
                ENG_U2_SEC_B_T1: "not_recorded",
                ENG_U2_SEC_B_T2: "not_recorded",
                ENG_U3_SEC_A_T1: "not_recorded",
                ENG_U3_SEC_A_T2: "not_recorded",
                ENG_U3_SEC_B_T1: "not_recorded",
                ENG_U3_SEC_B_T2: "not_recorded",
                ENG_U4_SEC_A_T1: "not_recorded",
                ENG_U4_SEC_A_T2: "not_recorded",
                ENG_U4_SEC_B_T1: "not_recorded",
                ENG_U4_SEC_B_T2: "not_recorded",
                ENG_U5_SEC_A_T1: "not_recorded",
                ENG_U5_SEC_A_T2: "not_recorded",
                ENG_U5_SEC_B_T1: "not_recorded",
                ENG_U5_SEC_B_T2: "not_recorded",
                ENG_U6_SEC_A_T1: "not_recorded",
                ENG_U6_SEC_A_T2: "not_recorded",
                ENG_U6_SEC_B_T1: "not_recorded",
                ENG_U6_SEC_B_T2: "not_recorded",
                ENG_U7_SEC_A_T1: "not_recorded",
                ENG_U7_SEC_A_T2: "not_recorded",
                ENG_U7_SEC_B_T1: "not_recorded",
                ENG_U7_SEC_B_T2: "not_recorded",
                ENG_U8_SEC_A_T1: "not_recorded",
                ENG_U8_SEC_A_T2: "not_recorded",
                ENG_U8_SEC_B_T1: "not_recorded",
                ENG_U8_SEC_B_T2: "not_recorded",
                ENG_U9_SEC_A_T1: "not_recorded",
                ENG_U9_SEC_A_T2: "not_recorded",
                ENG_U9_SEC_B_T1: "not_recorded",
                ENG_U9_SEC_B_T2: "not_recorded",
                ENG_U10_SEC_A_T1: "not_recorded",
                ENG_U10_SEC_A_T2: "not_recorded",
                ENG_U10_SEC_B_T1: "not_recorded",
                ENG_U10_SEC_B_T2: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            },
            ENG_STORY: {
              total: 10,
              notRecorded: 10,
              notWatched: 0,
              watchedOnly: 0,
              studied: 0,
              needsReview: 0,
              byNode: {
                ENG_LOST_WORLD_CH1: "not_recorded",
                ENG_LOST_WORLD_CH2: "not_recorded",
                ENG_LOST_WORLD_CH3: "not_recorded",
                ENG_LOST_WORLD_CH4: "not_recorded",
                ENG_LOST_WORLD_CH5: "not_recorded",
                ENG_LOST_WORLD_CH6: "not_recorded",
                ENG_LOST_WORLD_CH7: "not_recorded",
                ENG_LOST_WORLD_CH8: "not_recorded",
                ENG_LOST_WORLD_CH9: "not_recorded",
                ENG_LOST_WORLD_CH10: "not_recorded"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            }
          },
          HIS_G2_BAC: {
            "HIS_G2_BAC:FULL": {
              total: 24,
              notRecorded: 0,
              notWatched: 23,
              watchedOnly: 1,
              studied: 0,
              needsReview: 0,
              byNode: {
                HIS_U1_L1: "watched_only",
                HIS_U1_L2: "not_watched",
                HIS_U1_L3: "not_watched",
                HIS_U1_L4: "not_watched",
                HIS_U2_L1: "not_watched",
                HIS_U2_L2: "not_watched",
                HIS_U2_L3: "not_watched",
                HIS_U2_L4: "not_watched",
                HIS_U3_L1: "not_watched",
                HIS_U3_L2: "not_watched",
                HIS_U3_L3: "not_watched",
                HIS_U3_L4: "not_watched",
                HIS_U4_L1: "not_watched",
                HIS_U4_L2: "not_watched",
                HIS_U4_L3: "not_watched",
                HIS_U4_L4: "not_watched",
                HIS_U5_L1: "not_watched",
                HIS_U5_L2: "not_watched",
                HIS_U5_L3: "not_watched",
                HIS_U5_L4: "not_watched",
                HIS_U6_L1: "not_watched",
                HIS_U6_L2: "not_watched",
                HIS_U6_L3: "not_watched",
                HIS_U6_L4: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            }
          },
          PROG_AI_G2_BAC: {
            "PROG_AI_G2_BAC:FULL": {
              total: 23,
              notRecorded: 0,
              notWatched: 21,
              watchedOnly: 2,
              studied: 0,
              needsReview: 0,
              byNode: {
                PROG_1_1: "watched_only",
                PROG_1_2: "watched_only",
                PROG_1_3: "not_watched",
                PROG_1_4: "not_watched",
                PROG_2_1: "not_watched",
                PROG_2_2: "not_watched",
                PROG_2_3: "not_watched",
                PROG_3_1: "not_watched",
                PROG_3_2: "not_watched",
                PROG_3_3: "not_watched",
                PROG_4_1: "not_watched",
                PROG_4_2: "not_watched",
                PROG_4_3: "not_watched",
                PROG_4_4: "not_watched",
                PROG_5_1: "not_watched",
                PROG_5_2: "not_watched",
                PROG_5_3: "not_watched",
                PROG_6_1: "not_watched",
                PROG_6_2: "not_watched",
                PROG_6_3: "not_watched",
                PROG_7_1: "not_watched",
                PROG_7_2: "not_watched",
                PROG_7_3: "not_watched"
              },
              teacherCoveredCount: null,
              teacherCoveredNotStudiedCount: 0,
              teacherCoveredNeedsReviewCount: 0,
              teacherCoveredStudiedCount: 0,
              lessonStateModelVersion: 0
            }
          }
        },
        activeExternalSession: null,
        sq3rProgress: {},
        memoryUpdatedAt: null
      }
    },
    "learning.activeExternalSession": {
      json: null
    },
    "plans.currentDaily": {
      json: {
        plan: {
          title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
          summary: "\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629.\n\n\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636 \u0633\u0627\u0639\u0627\u062A \u064A\u0648\u0645\u064A\u0629). \u0645\u0648\u0627\u062F \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628: \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629\u060C \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629\u060C \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A. \u0623\u064F\u062F\u0631\u062C\u062A \u0645\u062A\u0637\u0644\u0628\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 (\u0648\u0627\u062C\u0628/\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u062F\u0631\u0633) \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0646\u064A\u0629.\n\n\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u064A\u062D\u0633\u0628 \u0645\u062F\u0629 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0627\u0644\u062F\u0642\u0627\u0626\u0642\u060C \u0648\u064A\u062A\u0631\u0643 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u064B\u0627 \u064A\u0648\u0645\u064A\u064B\u0627 15% \u0644\u0644\u0637\u0648\u0627\u0631\u0626 \u0648\u0627\u0644\u062A\u0623\u062E\u064A\u0631. \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629 \u0644\u0627 \u062A\u062A\u062C\u0627\u0648\u0632 90 \u062F\u0642\u064A\u0642\u0629\u060C \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0635\u0639\u0628\u0629 \u0623\u0648 \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u062A\u062D\u0635\u0644 \u0639\u0644\u0649 \u064A\u0648\u0645 \u0645\u0633\u062A\u0642\u0644. \u0643\u0644 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u062F\u062E\u0644\u062A \u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u062E\u0637\u0629 \u062F\u0648\u0646 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0633\u0639\u0629 \u0627\u0644\u064A\u0648\u0645\u064A\u0629.\n\n\u0643\u0644 \u0645\u0647\u0645\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629 \u0645\u062D\u062F\u062F \u0628\u062D\u0633\u0628 \u0639\u062F\u062F \u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u062A\u064A \u064A\u0646\u0627\u0633\u0628\u0647\u0627 \u0625\u064A\u0642\u0627\u0639\u0643. \u0644\u0645 \u0646\u062D\u0648\u0644 \u0637\u0648\u0644 \u0623\u064A \u0641\u064A\u062F\u064A\u0648 \u0625\u0644\u0649 \u0633\u0627\u0639\u0627\u062A \u0645\u0630\u0627\u0643\u0631\u0629 \u0623\u0648 \u0645\u062F\u062F \u0645\u0641\u0631\u0648\u0636\u0629.",
          executionStrategy: {
            objective: "\u0646\u0628\u062F\u0623 \u0628\u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062A\u064A \u0644\u0645 \u062A\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u0627\u060C \u0648\u0646\u0624\u062C\u0644 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0628\u0639\u062F \u0627\u0644\u0634\u0631\u062D \u0648\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0625\u0644\u0649 \u0645\u0627 \u0628\u0639\u062F \u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u062C\u062F\u064A\u062F.",
            rationale: "\u064A\u0641\u0635\u0644 StudyFlow \u0628\u064A\u0646 \u0645\u0634\u0627\u0647\u062F\u0629 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u062F\u0631\u0633. \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0644\u0643\u0644 \u062F\u0631\u0633 \u0647\u064A \u0627\u0644\u062A\u064A \u062A\u062D\u062F\u062F \u062A\u0631\u062A\u064A\u0628\u0647\u061B \u0644\u0627 \u062A\u062A\u0642\u062F\u0645 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0649 \u062F\u0631\u0633 \u0644\u0645 \u062A\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u060C \u0648\u0644\u0627 \u0646\u0641\u062A\u0631\u0636 \u062D\u0627\u0644\u0629 \u063A\u064A\u0631 \u0645\u0633\u062C\u0644\u0629.",
            phases: [
              {
                id: "exam_focus",
                title: "1. \u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0623\u0642\u0631\u0628",
                purpose: "\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
                actions: [
                  "\u0644\u0627 \u064A\u0648\u062C\u062F \u0627\u0645\u062A\u062D\u0627\u0646 \u0642\u0631\u064A\u0628 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0633\u0627\u0631 \u0639\u0627\u062C\u0644."
                ],
                completionCriteria: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062C\u0645\u064A\u0639 \u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u0645\u062D\u0641\u0648\u0638."
              },
              {
                id: "teacher_sync",
                title: "2. \u062C\u0647\u0651\u0632 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u062D\u0635\u0629 \u0642\u0631\u064A\u0628\u0629",
                purpose: "\u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646.",
                actions: [
                  "\u0625\u062A\u0645\u0627\u0645 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0623\u0648\u0644\u064B\u0627",
                  "\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u0645\u0631\u062A\u0628\u0637 \u0628\u0627\u0644\u0645\u0648\u0639\u062F"
                ],
                completionCriteria: "\u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0623\u0648 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0648\u062A\u062D\u062F\u064A\u062B \u0645\u0648\u0636\u0639 \u0627\u0644\u062D\u0636\u0648\u0631."
              },
              {
                id: "steady",
                title: "3. \u0627\u0633\u062A\u0643\u0645\u0644 \u0628\u0642\u064A\u0629 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u063A\u064A\u0631 \u0627\u0644\u0645\u0634\u0627\u0647\u062F\u0629",
                purpose: "\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
                actions: [
                  "\u0644\u0627 \u062A\u0648\u062C\u062F \u062F\u0631\u0648\u0633 \u062C\u062F\u064A\u062F\u0629 \u0623\u062E\u0631\u0649 \u063A\u064A\u0631 \u0645\u0634\u0627\u0647\u062F\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629."
                ],
                completionCriteria: "\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0627\u0644\u062F\u0631\u0633 \u0628\u0639\u062F \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0641\u0639\u0644\u064A\u0629."
              },
              {
                id: "backlog",
                title: "4. \u0627\u0644\u0627\u0644\u062A\u0632\u0627\u0645\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0627\u0644\u0623\u062E\u0631\u0649",
                purpose: "\u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0645\u0633\u0628\u0642\u064B\u0627 \u0645\u0639 \u0631\u0628\u0637\u0647\u0627 \u062F\u0648\u0646 \u062A\u0643\u0631\u0627\u0631.",
                actions: [
                  "\u0625\u0646\u0647\u0627\u0621 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0623\u0642\u0631\u0628 \u0645\u0648\u0639\u062F\u064B\u0627",
                  "\u0639\u062F\u0645 \u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0627\u0645 \u0645\u0643\u0631\u0631\u0629"
                ],
                completionCriteria: "\u062A\u0633\u062C\u064A\u0644 \u0625\u0643\u0645\u0627\u0644 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0639\u062F \u062A\u0646\u0641\u064A\u0630\u0647\u0627."
              },
              {
                id: "review_later",
                title: "5. \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0628\u0639\u062F \u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u062C\u062F\u064A\u062F",
                purpose: "\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
                actions: [
                  "\u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0631\u0627\u062C\u0639\u0627\u062A \u0645\u0624\u062C\u0644\u0629\u061B \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0644\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062A\u064A \u0644\u0645 \u064A\u064F\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u0627."
                ],
                completionCriteria: "\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0641\u0647\u0645 \u0648\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0627\u0644\u062F\u0631\u0633 \u0625\u0644\u0649 \u0645\u0643\u062A\u0645\u0644."
              }
            ]
          },
          durationLabel: "\u0665 \u062E\u0637\u0648\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u0662 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629",
          steps: [
            {
              day: "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621\u060C \u0669 \u062F\u064A\u0633\u0645\u0628\u0631",
              title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
              detail: "\u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u062F\u0631\u0633 \u0644\u0644\u0627\u062E\u062A\u0628\u0627\u0631",
              phaseId: "backlog",
              minutes: 0,
              category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
              curriculumNodeIds: [],
              existingTask: {
                id: 3,
                title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
                status: "todo",
                confidence: "exact",
                dueAt: "2026-12-09T19:00:00.000Z"
              },
              priority: "medium",
              difficulty: "unknown",
              lessonSize: "unknown",
              difficultyBasis: "unknown",
              difficultyConfidence: "low",
              sourcePages: [],
              scheduleState: "scheduled",
              dayIndex: 2,
              dateOffsetDays: 1,
              sourceStepIndex: 0,
              segmentIndex: 1,
              segmentCount: 1,
              plannerTaskId: 3,
              plannerTaskStatus: "todo"
            },
            {
              day: "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631",
              title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
              detail: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629",
              phaseId: "backlog",
              minutes: 0,
              category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
              curriculumNodeIds: [],
              existingTask: {
                id: 1,
                title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                status: "todo",
                confidence: "exact",
                dueAt: "2026-12-08T20:00:00.000Z"
              },
              priority: "high",
              difficulty: "unknown",
              lessonSize: "unknown",
              difficultyBasis: "unknown",
              difficultyConfidence: "low",
              sourcePages: [],
              scheduleState: "scheduled",
              dayIndex: 1,
              dateOffsetDays: 0,
              sourceStepIndex: 1,
              segmentIndex: 1,
              segmentCount: 1,
              plannerTaskId: 1,
              plannerTaskStatus: "todo"
            },
            {
              day: "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631",
              title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
              detail: "\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.",
              phaseId: "teacher_sync",
              minutes: 0,
              category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
              curriculumNodeIds: [],
              existingTask: {
                id: 6,
                title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                status: "todo",
                confidence: "strong",
                dueAt: "2026-12-08T12:00:00.000Z"
              },
              priority: "critical",
              difficulty: "unknown",
              lessonSize: "small",
              difficultyBasis: "unknown",
              difficultyConfidence: "low",
              priorityScore: 100,
              priorityReason: "\u0648\u0627\u062C\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0645\u0637\u0644\u0648\u0628 \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u062A\u0627\u0644\u064A.",
              priorityEvidenceConfidence: "low",
              sourcePages: [],
              scheduleState: "scheduled",
              dayIndex: 1,
              dateOffsetDays: 0,
              sourceTitle: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
              sourceStepIndex: 2,
              segmentIndex: 1,
              segmentCount: 1,
              plannerTaskId: 6,
              plannerTaskStatus: "todo"
            },
            {
              day: "\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621\u060C \u0669 \u062F\u064A\u0633\u0645\u0628\u0631",
              title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
              detail: "\u0645\u0642\u062A\u0631\u062D \u062A\u0634\u063A\u064A\u0644\u064A \u0644\u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0645\u0629 \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0635\u064A\u0631\u0629 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0644\u0651\u0642\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646.",
              phaseId: "teacher_sync",
              minutes: 0,
              category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
              curriculumNodeIds: [],
              existingTask: {
                id: 7,
                title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
                status: "todo",
                confidence: "strong",
                dueAt: "2026-12-09T09:37:48.000Z"
              },
              priority: "critical",
              difficulty: "unknown",
              lessonSize: "small",
              difficultyBasis: "unknown",
              difficultyConfidence: "low",
              priorityScore: 100,
              priorityReason: "\u0627\u0645\u062A\u062D\u0627\u0646 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0645\u0637\u0644\u0648\u0628 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u062A\u0627\u0644\u064A.",
              priorityEvidenceConfidence: "low",
              sourcePages: [],
              scheduleState: "scheduled",
              dayIndex: 2,
              dateOffsetDays: 1,
              sourceTitle: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
              sourceStepIndex: 3,
              segmentIndex: 1,
              segmentCount: 1,
              plannerTaskId: 7,
              plannerTaskStatus: "todo"
            },
            {
              day: "\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631",
              title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
              detail: "\u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0639\u0644\u0649 Vocabulary \u0648Reading & Skills",
              phaseId: "backlog",
              minutes: 0,
              category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
              curriculumNodeIds: [],
              existingTask: {
                id: 2,
                title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
                status: "todo",
                confidence: "exact",
                dueAt: "2026-12-08T20:00:00.000Z"
              },
              priority: "high",
              difficulty: "unknown",
              lessonSize: "unknown",
              difficultyBasis: "unknown",
              difficultyConfidence: "low",
              priorityScore: 80,
              priorityReason: "\u0627\u0644\u062A\u0632\u0627\u0645 \u0645\u0641\u062A\u0648\u062D \u0645\u0633\u062C\u0644 \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0645\u0647\u0627\u0645\u0643.",
              priorityEvidenceConfidence: "low",
              sourcePages: [],
              scheduleState: "scheduled",
              dayIndex: 1,
              dateOffsetDays: 0,
              sourceTitle: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
              sourceStepIndex: 4,
              segmentIndex: 1,
              segmentCount: 1,
              plannerTaskId: 2,
              plannerTaskStatus: "todo"
            }
          ],
          habits: [
            {
              title: "\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0643\u0644 \u062F\u0631\u0633 \u0641\u0648\u0631 \u0625\u0646\u0647\u0627\u0626\u0647",
              cue: "\u0628\u0639\u062F \u0625\u0643\u0645\u0627\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0634\u0631\u062D \u0623\u0648 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0645\u0646 \u0627\u0644\u0645\u0635\u062F\u0631"
            }
          ],
          memorySnapshot: {
            version: 2,
            capturedAt: "2026-12-08T09:50:02.803Z",
            student: {
              educationSystem: "baccalaureate",
              gradeYear: "\u0627\u0644\u0635\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0627\u0644\u062B\u0627\u0646\u0648\u064A \u2013 \u062F\u0641\u0639\u0629 2027",
              track: "\u0627\u0644\u0647\u0646\u062F\u0633\u0629 \u0648\u0639\u0644\u0648\u0645 \u0627\u0644\u062D\u0627\u0633\u0628",
              subjectIds: [
                "ARB_G2_BAC",
                "ENG1_G2_BAC",
                "HIS_G2_BAC",
                "PROG_AI_G2_BAC"
              ]
            },
            studyConditions: {
              dailyMinutes: null,
              daysPerWeek: null,
              energyLevel: "unknown",
              moraleLevel: "unknown",
              resourceConstraints: ""
            },
            curriculumEvidence: [
              {
                kind: "student_frontier",
                subjectId: "ARB_G2_BAC",
                branchId: "ARB_NAHW",
                value: "ARB_U1_N2",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "student_frontier",
                subjectId: "ARB_G2_BAC",
                branchId: "ARB_BALAGHA",
                value: "ARB_C04_KHABARI_ENSHAEI",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "student_frontier",
                subjectId: "ARB_G2_BAC",
                branchId: "ARB_TEXTS",
                value: "ARB_U1_L2",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "student_frontier",
                subjectId: "ENG1_G2_BAC",
                branchId: "ENG1_G2_BAC:Living Well in a Complex World",
                value: "ENG_U1_SEC_A_T2",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "student_frontier",
                subjectId: "HIS_G2_BAC",
                branchId: "HIS_G2_BAC:\u0645\u0635\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u0627\u0636\u064A \u0648\u0627\u0644\u062D\u0627\u0636\u0631",
                value: "HIS_U1_L1",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "student_frontier",
                subjectId: "PROG_AI_G2_BAC",
                branchId: "PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639",
                value: "PROG_1_2",
                provenance: {
                  source: "student_profile.learningCourseProgress",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              }
            ],
            learningSignals: [],
            teacherSignals: [
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629 |\u062D\u0644\u0642\u0629 \u0666 \u0645\u0639 \u0645\u0633\u062A\u0631 \u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0645\u0639\u0637\u064A",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=px1GDCRZdec"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-07T18:25:30.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0627\u0646\u062A \u0636\u0639\u064A\u0641 \u0648 \u0644\u0627 \u0645\u062A\u0633\u0648\u062D \u061F\u0665 \u062D\u0627\u062C\u0627\u062A \u0644\u0627\u0632\u0645 \u062A\u0644\u0627\u0642\u064A\u0647\u0627 \u0642\u0628\u0644  \u0645\u0627 \u062A\u063A\u064A\u0631 \u0645\u062F\u0631\u0633\u0643 .. \u0648 \u0627\u0644\u062E\u0627\u0645\u0633\u0647 \u0627\u0647\u0645\u0647\u0645",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=xuoMBcCrntI"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-07T18:22:55.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0639\u0627\u064A\u0632 \u062A\u0636\u0639\u0641 \u062F\u0648\u0644\u0629\u061F \u0627\u0633\u062A\u0647\u062F\u0641 \u0634\u0628\u0627\u0628\u0647\u0627..",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=HIVLzaaNBoM"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-06T19:35:08.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 1
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: '"\u0627\u0644\u0632\u0645\u0644\u0643\u0627\u0648\u064A \u0641\u0627\u0647\u0645 \u0643\u0648\u0631\u0629\u060C \u0648\u0627\u0644\u0623\u0647\u0644\u0627\u0648\u064A \u0623\u0647\u0644\u0627\u0648\u064A \u0628\u0627\u0644\u0641\u0637\u0631\u0629"  \u{1F9D0}\u0645\u0646 \u0628\u0648\u062F\u0643\u0627\u0633\u062A (\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629 )\u{1F399}\uFE0F',
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=9BYBgRHP19I"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-06T14:30:08.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 1
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0645\u0643\u0644\u0641\u064A\u0646 \u0646\u0641\u0633\u0646\u0627 50 \u062C\u0646\u064A\u0647 \u062A\u0645\u0646 \u0639\u0644\u0628\u0629 \u0643\u0634\u0631\u064A \u0639\u0634\u0627\u0646  \u0646\u0648\u0635\u0644\u0643 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0629..\u0645\u0646 \u0645\u0631\u0627\u062C\u0639\u0629 combo 3 - \u062C\u063A\u0631\u0627\u0641\u064A\u0627 - \u062A\u0627\u0644\u062A\u0629 \u062B\u0627\u0646\u0648\u064A",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=lLWggj7QwM8"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-05T18:26:31.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 2
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0644\u0648 \u0627\u063A\u0633\u0644 \u0635\u062D\u0648\u0646 \u0628\u0631\u0629 \u0627\u062D\u0633\u0646 \u0645\u0627 \u0627\u0643\u0648\u0646 \u0645\u0647\u0646\u062F\u0633 \u0647\u0646\u0627..!",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=LZXHGUbwgBs"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-05T15:34:13.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 2
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_AR_MOHAMED_SALAH",
                  teacherName: "\u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D",
                  announcementType: "new_content",
                  title: "\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0634\u0647\u0631\u064A\u0629 | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u0662\u0660\u0662\u0667 | \u0645\u0639 \u0623. \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u270C\u{1F3FB}",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=Fusb6Nz-n6M"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-05T12:29:13.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 2
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0631\u0642\u0645 \u0661\u0661 \u0645\u0634 \u0633\u0628\u0627\u0643 \u0623\u0635\u0644\u0627\u064B.\u060C \u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u062A\u062E\u062A\u0635\u0631 \u062D\u0643\u0627\u064A\u0627\u062A  \u0643\u062A\u064A\u0631..  \u0628\u0648\u062F\u0643\u0627\u0633\u062A (\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629)\u{1F399}\uFE0F",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=NRMB4VHTQ5Q"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-03T16:10:05.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 4
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 COMBO 3 \u{1F525} | \u062D\u0627\u062C\u0627\u062A \u0641\u064A \u0627\u0644\u062C\u063A\u0631\u0627\u0641\u064A\u0627 \u0644\u0627\u0632\u0645 \u062A\u0639\u0631\u0641\u0647\u0627 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646! | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u2013 \u0645\u0633\u062A\u0631 \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=i1KGPgOB44Y"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-03T16:00:30.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 4
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_EN_MAHMOUD_RADWAN",
                  teacherName: "\u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646",
                  announcementType: "new_content",
                  title: "\u0631\u062D\u0644\u0629 \u0627\u0644\u0628\u062D\u062B \u0639\u0646 \u0627\u0644\u0642\u0644\u0645 \u0627\u0644\u0627\u0632\u0631\u0642 .. \u062A\u0633\u0631\u064A\u0628 \u062D\u064A\u0627\u0629 \u0637\u0627\u0644\u0628 \u062B\u0627\u0646\u0648\u064A \u0648\u0628\u0643\u0627\u0644\u0648\u0631\u064A\u0627  \u{1F602} #\u0627\u0646\u062C\u0644\u0634\u0627\u0648\u064A #\u062D\u0643\u0627\u064A\u0627\u062A_\u0627\u0644\u0641\u0631\u0641\u0648\u0634",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=hr5YsglxG9U"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-02T20:20:53.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 5
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_EN_MAHMOUD_RADWAN",
                  teacherName: "\u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646",
                  announcementType: "new_content",
                  title: "\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0645\u062A\u062D\u0627\u0646 \u062A\u0627\u0646\u064A\u0629 \u0628\u0643\u0627\u0644\u0648\u0631\u064A\u0627 #\u0627\u0646\u062C\u0644\u0634\u0627\u0648\u064A",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=-dn4FFZwLzw"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-02T17:24:54.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 5
                }
              },
              {
                kind: "teacher_public_update",
                value: {
                  teacherId: "T_HIS_AHMED_GHONIEM",
                  teacherName: "\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  announcementType: "new_content",
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 COMBO 3 \u{1F525} | \u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0628\u0630\u0643\u0627\u0621 \u0645\u0634 \u0628\u0627\u0644\u062D\u0641\u0638 | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u2013 \u0645\u0633\u062A\u0631 \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645",
                  affectedDate: null,
                  url: "https://www.youtube.com/watch?v=H9ggLt8Qyew"
                },
                provenance: {
                  source: "teacher_public_updates",
                  observedAt: "2026-12-02T16:00:09.000Z",
                  confidence: "medium",
                  freshness: "fresh",
                  ageDays: 5
                }
              }
            ],
            teacherSchedule: [
              {
                kind: "teacher_class_schedule",
                subjectId: "ARB_G2_BAC",
                value: {
                  dayOfWeek: 6,
                  startTime: "17:00"
                },
                provenance: {
                  source: "student_profile.teacherSchedules",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "teacher_class_schedule",
                subjectId: "ARB_G2_BAC",
                value: {
                  dayOfWeek: 2,
                  startTime: "18:30"
                },
                provenance: {
                  source: "student_profile.teacherSchedules",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "teacher_class_schedule",
                subjectId: "ENG1_G2_BAC",
                value: {
                  dayOfWeek: 0,
                  startTime: "19:00"
                },
                provenance: {
                  source: "student_profile.teacherSchedules",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "teacher_class_schedule",
                subjectId: "HIS_G2_BAC",
                value: {
                  dayOfWeek: 3,
                  startTime: "17:30"
                },
                provenance: {
                  source: "student_profile.teacherSchedules",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "teacher_class_schedule",
                subjectId: "PROG_AI_G2_BAC",
                value: {
                  dayOfWeek: 4,
                  startTime: "20:00"
                },
                provenance: {
                  source: "student_profile.teacherSchedules",
                  observedAt: null,
                  confidence: "medium",
                  freshness: "unknown",
                  ageDays: null
                }
              }
            ],
            openTasks: [
              {
                kind: "open_task",
                entityId: "6",
                value: {
                  title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                  status: "todo",
                  category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629",
                  priority: "high",
                  estimatedMinutes: 25,
                  dueAt: "2026-12-08T12:00:00.000Z",
                  goalId: 5
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:48:24.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "open_task",
                entityId: "1",
                value: {
                  title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                  status: "todo",
                  category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
                  priority: "high",
                  estimatedMinutes: 45,
                  dueAt: "2026-12-08T20:00:00.000Z",
                  goalId: 1
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:37:47.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "open_task",
                entityId: "2",
                value: {
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
                  status: "todo",
                  category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
                  priority: "high",
                  estimatedMinutes: 35,
                  dueAt: "2026-12-08T20:00:00.000Z",
                  goalId: 1
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:37:47.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "open_task",
                entityId: "7",
                value: {
                  title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
                  status: "todo",
                  category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
                  priority: "high",
                  estimatedMinutes: 30,
                  dueAt: "2026-12-09T09:37:48.000Z",
                  goalId: null
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:49:00.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "open_task",
                entityId: "3",
                value: {
                  title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
                  status: "todo",
                  category: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
                  priority: "medium",
                  estimatedMinutes: 30,
                  dueAt: "2026-12-09T19:00:00.000Z",
                  goalId: 1
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:37:47.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              }
            ],
            completedTasks: [
              {
                kind: "completed_task",
                entityId: "4",
                value: {
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]",
                  status: "done",
                  category: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
                  priority: "low",
                  estimatedMinutes: 25,
                  dueAt: "2026-12-08T20:00:00.000Z",
                  goalId: 1
                },
                provenance: {
                  source: "tasks",
                  observedAt: "2026-12-08T09:37:47.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              }
            ],
            calendar: [
              {
                kind: "calendar_commitment",
                entityId: "task-6",
                value: {
                  title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                  type: "task",
                  startAt: "2026-12-08T12:00:00.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "calendar_commitment",
                entityId: "task-1",
                value: {
                  title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                  type: "task",
                  startAt: "2026-12-08T20:00:00.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "calendar_commitment",
                entityId: "task-2",
                value: {
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
                  type: "task",
                  startAt: "2026-12-08T20:00:00.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "calendar_commitment",
                entityId: "task-4",
                value: {
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]",
                  type: "task",
                  startAt: "2026-12-08T20:00:00.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "calendar_commitment",
                entityId: "task-7",
                value: {
                  title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
                  type: "task",
                  startAt: "2026-12-09T09:37:48.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              },
              {
                kind: "calendar_commitment",
                entityId: "task-3",
                value: {
                  title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
                  type: "task",
                  startAt: "2026-12-09T19:00:00.000Z",
                  endAt: null,
                  allDay: true
                },
                provenance: {
                  source: "calendar_events",
                  observedAt: null,
                  confidence: "high",
                  freshness: "unknown",
                  ageDays: null
                }
              }
            ],
            activeGoals: [
              {
                kind: "active_goal",
                entityId: "1",
                value: {
                  title: "\u0625\u0646\u0647\u0627\u0621 \u0648\u062D\u062F\u0629 \u0627\u0644\u0646\u062D\u0648 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629",
                  targetDate: null,
                  progress: 25
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:37:47.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "active_goal",
                entityId: "2",
                value: {
                  title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
                  targetDate: null,
                  progress: 0
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:46:56.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "active_goal",
                entityId: "5",
                value: {
                  title: "\u0645\u0647\u0645\u0629: \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                  targetDate: "2026-12-08T12:00:00.000Z",
                  progress: 0
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:48:24.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "active_goal",
                entityId: "4",
                value: {
                  title: "\u0645\u0647\u0645\u0629: \u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                  targetDate: "2026-12-08T20:00:00.000Z",
                  progress: 0
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:48:24.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "active_goal",
                entityId: "6",
                value: {
                  title: "\u0645\u0647\u0645\u0629: \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
                  targetDate: "2026-12-08T20:00:00.000Z",
                  progress: 0
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:46:56.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              },
              {
                kind: "active_goal",
                entityId: "3",
                value: {
                  title: "\u0645\u0647\u0645\u0629: \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
                  targetDate: "2026-12-09T19:00:00.000Z",
                  progress: 0
                },
                provenance: {
                  source: "goals",
                  observedAt: "2026-12-08T09:46:56.000Z",
                  confidence: "high",
                  freshness: "fresh",
                  ageDays: 0
                }
              }
            ],
            routines: [],
            availableBooks: [],
            sourceCoverage: {
              profileAvailable: true,
              taskRecords: 6,
              calendarRecords: 6,
              teacherScheduleRecords: 5,
              curriculumFrontierRecords: 6,
              routineRecords: 0
            }
          },
          strategy: {
            version: 1,
            baseline: {
              createdAt: "2026-12-08T09:46:56.452Z",
              title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
              summary: "\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629. \u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636",
              steps: [
                {
                  key: "task:3",
                  title: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]",
                  dayIndex: 2,
                  priority: "medium",
                  phaseId: "backlog",
                  deferred: false
                },
                {
                  key: "task:5",
                  title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                  dayIndex: 1,
                  priority: "critical",
                  phaseId: "teacher_sync",
                  deferred: false
                },
                {
                  key: "task:1",
                  title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                  dayIndex: 1,
                  priority: "critical",
                  phaseId: "teacher_sync",
                  deferred: false
                },
                {
                  key: "task:2",
                  title: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]",
                  dayIndex: 1,
                  priority: "high",
                  phaseId: "backlog",
                  deferred: false
                }
              ]
            },
            revision: {
              number: 2,
              createdAt: "2026-12-08T09:50:02.973Z",
              status: "adapted",
              headline: "\u062A\u0639\u062F\u064A\u0644 \u0639\u0627\u062C\u0644 \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0627\u0645\u062A\u062D\u0627\u0646",
              rationale: "\u0627\u062D\u062A\u0641\u0638\u0646\u0627 \u0628\u0646\u0633\u062E\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629\u060C \u0648\u0642\u0627\u0631\u0646\u0651\u0627\u0647\u0627 \u0628\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062D\u0627\u0644\u064A. \u0633\u0628\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644: \u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627\u060C \u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644.",
              hasPreviousVersion: true,
              triggers: [
                {
                  code: "exam_imminent",
                  label: "\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627",
                  detail: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."
                },
                {
                  code: "student_obstacle",
                  label: "\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644",
                  detail: "\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"
                }
              ],
              diff: {
                added: [
                  {
                    key: "task:7",
                    title: "\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A",
                    dayIndex: 2,
                    priority: "critical",
                    phaseId: "teacher_sync",
                    deferred: false
                  }
                ],
                removed: [],
                rescheduled: [],
                reprioritized: [],
                deferred: [],
                preservedCount: 4
              }
            },
            history: [
              {
                number: 0,
                createdAt: "2026-12-08T09:46:56.452Z",
                status: "baseline",
                headline: "\u0646\u0642\u0637\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u2014 \u0627\u0644\u062E\u0637\u0629 \u0623\u064F\u0646\u0634\u0626\u062A \u0645\u0646 \u0648\u0636\u0639\u0643 \u0627\u0644\u062D\u0627\u0644\u064A",
                rationale: "\u062F\u064A \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629 \u0627\u0644\u062A\u064A \u0633\u0646\u0642\u064A\u0633 \u0639\u0644\u064A\u0647\u0627 \u0623\u064A \u062A\u0639\u062F\u064A\u0644 \u0644\u0627\u062D\u0642. \u062A\u0645 \u0627\u062D\u062A\u0633\u0627\u0628 \u0627\u0644\u0625\u0634\u0627\u0631\u0627\u062A \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0639\u0646\u062F \u0625\u0646\u0634\u0627\u0626\u0647\u0627\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0646\u0633\u062E\u0629 \u0623\u0642\u062F\u0645 \u0646\u062F\u0651\u0639\u064A \u0627\u0644\u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0647\u0627.",
                hasPreviousVersion: false,
                triggers: [
                  {
                    code: "exam_imminent",
                    label: "\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627",
                    detail: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ] \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."
                  },
                  {
                    code: "student_obstacle",
                    label: "\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644",
                    detail: "\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"
                  }
                ],
                diff: {
                  added: [],
                  removed: [],
                  rescheduled: [],
                  reprioritized: [],
                  deferred: [],
                  preservedCount: 0
                }
              },
              {
                number: 1,
                createdAt: "2026-12-08T09:48:24.131Z",
                status: "adapted",
                headline: "\u062A\u0639\u062F\u064A\u0644 \u0639\u0627\u062C\u0644 \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0627\u0645\u062A\u062D\u0627\u0646",
                rationale: "\u0627\u062D\u062A\u0641\u0638\u0646\u0627 \u0628\u0646\u0633\u062E\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629\u060C \u0648\u0642\u0627\u0631\u0646\u0651\u0627\u0647\u0627 \u0628\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062D\u0627\u0644\u064A. \u0633\u0628\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644: \u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627\u060C \u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644.",
                hasPreviousVersion: true,
                triggers: [
                  {
                    code: "exam_imminent",
                    label: "\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627",
                    detail: "\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ] \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."
                  },
                  {
                    code: "student_obstacle",
                    label: "\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644",
                    detail: "\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"
                  }
                ],
                diff: {
                  added: [
                    {
                      key: "task:6",
                      title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                      dayIndex: 1,
                      priority: "critical",
                      phaseId: "teacher_sync",
                      deferred: false
                    }
                  ],
                  removed: [
                    {
                      key: "task:5",
                      title: "\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB",
                      dayIndex: 1,
                      priority: "critical",
                      phaseId: "teacher_sync",
                      deferred: false
                    }
                  ],
                  rescheduled: [],
                  reprioritized: [
                    {
                      key: "task:1",
                      title: "\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]",
                      dayIndex: 1,
                      priority: "high",
                      phaseId: "backlog",
                      deferred: false
                    }
                  ],
                  deferred: [],
                  preservedCount: 2
                }
              }
            ]
          }
        },
        generatedAt: "2026-12-08T09:46:56.000Z",
        needsRefresh: true,
        sourceFingerprint: "6ac0ec07a0e75403d2886b88c3d89fef",
        dailyMinutes: 120,
        taskCount: 5
      },
      meta: {
        values: {
          generatedAt: [
            "Date"
          ]
        }
      }
    },
    "plans.list": {
      json: [
        {
          id: 1,
          userId: 1,
          prompt: "SIE_DAILY_PLAN_V5:5a5edc3930a6d6e1914568aa2ce943c6:",
          title: "\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
          planJson: '{"title":"\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629","summary":"\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629.\\n\\n\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636 \u0633\u0627\u0639\u0627\u062A \u064A\u0648\u0645\u064A\u0629). \u0645\u0648\u0627\u062F \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628: \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629\u060C \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629\u060C \u0627\u0644\u062A\u0627\u0631\u064A\u062E\u060C \u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A. \u0623\u064F\u062F\u0631\u062C\u062A \u0645\u062A\u0637\u0644\u0628\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 (\u0648\u0627\u062C\u0628/\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u062F\u0631\u0633) \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0646\u064A\u0629.\\n\\n\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u064A\u062D\u0633\u0628 \u0645\u062F\u0629 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0627\u0644\u062F\u0642\u0627\u0626\u0642\u060C \u0648\u064A\u062A\u0631\u0643 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u064B\u0627 \u064A\u0648\u0645\u064A\u064B\u0627 15% \u0644\u0644\u0637\u0648\u0627\u0631\u0626 \u0648\u0627\u0644\u062A\u0623\u062E\u064A\u0631. \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629 \u0644\u0627 \u062A\u062A\u062C\u0627\u0648\u0632 90 \u062F\u0642\u064A\u0642\u0629\u060C \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0635\u0639\u0628\u0629 \u0623\u0648 \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u062A\u062D\u0635\u0644 \u0639\u0644\u0649 \u064A\u0648\u0645 \u0645\u0633\u062A\u0642\u0644. \u0643\u0644 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u062F\u062E\u0644\u062A \u0646\u0627\u0641\u0630\u0629 \u0627\u0644\u062E\u0637\u0629 \u062F\u0648\u0646 \u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u0633\u0639\u0629 \u0627\u0644\u064A\u0648\u0645\u064A\u0629.\\n\\n\u0643\u0644 \u0645\u0647\u0645\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629 \u0645\u062D\u062F\u062F \u0628\u062D\u0633\u0628 \u0639\u062F\u062F \u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u062A\u064A \u064A\u0646\u0627\u0633\u0628\u0647\u0627 \u0625\u064A\u0642\u0627\u0639\u0643. \u0644\u0645 \u0646\u062D\u0648\u0644 \u0637\u0648\u0644 \u0623\u064A \u0641\u064A\u062F\u064A\u0648 \u0625\u0644\u0649 \u0633\u0627\u0639\u0627\u062A \u0645\u0630\u0627\u0643\u0631\u0629 \u0623\u0648 \u0645\u062F\u062F \u0645\u0641\u0631\u0648\u0636\u0629.","executionStrategy":{"objective":"\u0646\u0628\u062F\u0623 \u0628\u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062A\u064A \u0644\u0645 \u062A\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u0627\u060C \u0648\u0646\u0624\u062C\u0644 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0628\u0639\u062F \u0627\u0644\u0634\u0631\u062D \u0648\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0625\u0644\u0649 \u0645\u0627 \u0628\u0639\u062F \u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u062C\u062F\u064A\u062F.","rationale":"\u064A\u0641\u0635\u0644 StudyFlow \u0628\u064A\u0646 \u0645\u0634\u0627\u0647\u062F\u0629 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u062F\u0631\u0633. \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0644\u0643\u0644 \u062F\u0631\u0633 \u0647\u064A \u0627\u0644\u062A\u064A \u062A\u062D\u062F\u062F \u062A\u0631\u062A\u064A\u0628\u0647\u061B \u0644\u0627 \u062A\u062A\u0642\u062F\u0645 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0649 \u062F\u0631\u0633 \u0644\u0645 \u062A\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u060C \u0648\u0644\u0627 \u0646\u0641\u062A\u0631\u0636 \u062D\u0627\u0644\u0629 \u063A\u064A\u0631 \u0645\u0633\u062C\u0644\u0629.","phases":[{"id":"exam_focus","title":"1. \u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0623\u0642\u0631\u0628","purpose":"\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.","actions":["\u0644\u0627 \u064A\u0648\u062C\u062F \u0627\u0645\u062A\u062D\u0627\u0646 \u0642\u0631\u064A\u0628 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0633\u0627\u0631 \u0639\u0627\u062C\u0644."],"completionCriteria":"\u0645\u0631\u0627\u062C\u0639\u0629 \u062C\u0645\u064A\u0639 \u0645\u0648\u0636\u0648\u0639\u0627\u062A \u0627\u0644\u0646\u0637\u0627\u0642 \u0627\u0644\u0645\u062D\u0641\u0648\u0638."},{"id":"teacher_sync","title":"2. \u062C\u0647\u0651\u0632 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u062D\u0635\u0629 \u0642\u0631\u064A\u0628\u0629","purpose":"\u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646.","actions":["\u0625\u062A\u0645\u0627\u0645 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0623\u0648\u0644\u064B\u0627","\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u0645\u0631\u062A\u0628\u0637 \u0628\u0627\u0644\u0645\u0648\u0639\u062F"],"completionCriteria":"\u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0623\u0648 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0648\u062A\u062D\u062F\u064A\u062B \u0645\u0648\u0636\u0639 \u0627\u0644\u062D\u0636\u0648\u0631."},{"id":"steady","title":"3. \u0627\u0633\u062A\u0643\u0645\u0644 \u0628\u0642\u064A\u0629 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u063A\u064A\u0631 \u0627\u0644\u0645\u0634\u0627\u0647\u062F\u0629","purpose":"\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.","actions":["\u0644\u0627 \u062A\u0648\u062C\u062F \u062F\u0631\u0648\u0633 \u062C\u062F\u064A\u062F\u0629 \u0623\u062E\u0631\u0649 \u063A\u064A\u0631 \u0645\u0634\u0627\u0647\u062F\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629."],"completionCriteria":"\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0627\u0644\u062F\u0631\u0633 \u0628\u0639\u062F \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0641\u0639\u0644\u064A\u0629."},{"id":"backlog","title":"4. \u0627\u0644\u0627\u0644\u062A\u0632\u0627\u0645\u0627\u062A \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0627\u0644\u0623\u062E\u0631\u0649","purpose":"\u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0641\u062A\u0648\u062D\u0629 \u0627\u0644\u0645\u0633\u062C\u0644\u0629 \u0645\u0633\u0628\u0642\u064B\u0627 \u0645\u0639 \u0631\u0628\u0637\u0647\u0627 \u062F\u0648\u0646 \u062A\u0643\u0631\u0627\u0631.","actions":["\u0625\u0646\u0647\u0627\u0621 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0623\u0642\u0631\u0628 \u0645\u0648\u0639\u062F\u064B\u0627","\u0639\u062F\u0645 \u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0627\u0645 \u0645\u0643\u0631\u0631\u0629"],"completionCriteria":"\u062A\u0633\u062C\u064A\u0644 \u0625\u0643\u0645\u0627\u0644 \u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u0639\u062F \u062A\u0646\u0641\u064A\u0630\u0647\u0627."},{"id":"review_later","title":"5. \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0628\u0639\u062F \u0627\u0633\u062A\u0643\u0645\u0627\u0644 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u062C\u062F\u064A\u062F","purpose":"\u0644\u0627 \u062A\u0648\u062C\u062F \u062E\u0637\u0648\u0629 \u0625\u0636\u0627\u0641\u064A\u0629 \u0645\u0648\u062B\u0642\u0629 \u0644\u0647\u0630\u0647 \u0627\u0644\u0645\u0631\u062D\u0644\u0629 \u0636\u0645\u0646 \u0633\u0639\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.","actions":["\u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0631\u0627\u062C\u0639\u0627\u062A \u0645\u0624\u062C\u0644\u0629\u061B \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0644\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u062A\u064A \u0644\u0645 \u064A\u064F\u0634\u0627\u0647\u062F \u0634\u0631\u062D\u0647\u0627."],"completionCriteria":"\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0641\u0647\u0645 \u0648\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0627\u0644\u062F\u0631\u0633 \u0625\u0644\u0649 \u0645\u0643\u062A\u0645\u0644."}]},"durationLabel":"\u0665 \u062E\u0637\u0648\u0629 \u0645\u0648\u0632\u0639\u0629 \u0639\u0644\u0649 \u0662 \u064A\u0648\u0645 \u062F\u0631\u0627\u0633\u0629","steps":[{"day":"\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621\u060C \u0669 \u062F\u064A\u0633\u0645\u0628\u0631","title":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","detail":"\u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u062C\u0627\u0647\u0632\u064A\u0629 \u0627\u0644\u062F\u0631\u0633 \u0644\u0644\u0627\u062E\u062A\u0628\u0627\u0631","phaseId":"backlog","minutes":0,"category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","curriculumNodeIds":[],"existingTask":{"id":3,"title":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","status":"todo","confidence":"exact","dueAt":"2026-12-09T19:00:00.000Z"},"priority":"medium","difficulty":"unknown","lessonSize":"unknown","difficultyBasis":"unknown","difficultyConfidence":"low","sourcePages":[],"scheduleState":"scheduled","dayIndex":2,"dateOffsetDays":1,"sourceStepIndex":0,"segmentIndex":1,"segmentCount":1,"plannerTaskId":3,"plannerTaskStatus":"todo"},{"day":"\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631","title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","detail":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0639\u0644\u0644 \u0627\u0644\u0645\u0646\u0639 \u0648\u062A\u0637\u0628\u064A\u0642 15 \u062C\u0645\u0644\u0629","phaseId":"backlog","minutes":0,"category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","curriculumNodeIds":[],"existingTask":{"id":1,"title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","status":"todo","confidence":"exact","dueAt":"2026-12-08T20:00:00.000Z"},"priority":"high","difficulty":"unknown","lessonSize":"unknown","difficultyBasis":"unknown","difficultyConfidence":"low","sourcePages":[],"scheduleState":"scheduled","dayIndex":1,"dateOffsetDays":0,"sourceStepIndex":1,"segmentIndex":1,"segmentCount":1,"plannerTaskId":1,"plannerTaskStatus":"todo"},{"day":"\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631","title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","detail":"\u064A\u0634\u062A\u0631\u0637 \u0627\u0644\u0645\u062F\u0631\u0633 \u0645\u0639 \u0623. \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646 \u0625\u062A\u0645\u0627\u0645 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u062F\u0631\u0633 \xABVocabulary\xBB. \u0646\u0641\u0651\u0630 \u0627\u0644\u0648\u0627\u062C\u0628 \u0627\u0644\u0630\u064A \u062D\u062F\u062F\u0647 \u0627\u0644\u0645\u062F\u0631\u0633 \u0641\u0642\u0637 \u0648\u0633\u062C\u0651\u0644 \u0625\u0643\u0645\u0627\u0644\u0647\u061B \u0627\u0644\u0646\u0638\u0627\u0645 \u0644\u0627 \u064A\u0624\u0644\u0641 \u0648\u0627\u062C\u0628\u0627\u062A \u0623\u0648 \u0623\u0633\u0626\u0644\u0629.\\n\u0644\u0645 \u062A\u062A\u0633\u0639 \u0646\u0627\u0641\u0630\u0629 7 \u0623\u064A\u0627\u0645 \u0644\u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0641\u0642 \u0625\u064A\u0642\u0627\u0639\u0643\u061B \u0627\u062D\u062A\u064F\u0641\u0638 \u0628\u0647\u0627 \u0644\u0644\u062F\u0648\u0631\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u062F\u0644 \u062A\u0643\u062F\u064A\u0633 \u0627\u0644\u062C\u062F\u0648\u0644.","phaseId":"teacher_sync","minutes":0,"category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629","curriculumNodeIds":[],"existingTask":{"id":6,"title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","status":"todo","confidence":"strong","dueAt":"2026-12-08T12:00:00.000Z"},"priority":"critical","difficulty":"unknown","lessonSize":"small","difficultyBasis":"unknown","difficultyConfidence":"low","priorityScore":100,"priorityReason":"\u0648\u0627\u062C\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0645\u0637\u0644\u0648\u0628 \u0642\u0628\u0644 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u062A\u0627\u0644\u064A.","priorityEvidenceConfidence":"low","sourcePages":[],"scheduleState":"scheduled","dayIndex":1,"dateOffsetDays":0,"sourceTitle":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","sourceStepIndex":2,"segmentIndex":1,"segmentCount":1,"plannerTaskId":6,"plannerTaskStatus":"todo"},{"day":"\u0627\u0644\u0623\u0631\u0628\u0639\u0627\u0621\u060C \u0669 \u062F\u064A\u0633\u0645\u0628\u0631","title":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","detail":"\u0645\u0642\u062A\u0631\u062D \u062A\u0634\u063A\u064A\u0644\u064A \u0644\u0625\u0646\u0634\u0627\u0621 \u0645\u0647\u0645\u0629 \u0645\u0631\u0627\u062C\u0639\u0629 \u0642\u0635\u064A\u0631\u0629 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0639\u0644\u0651\u0642\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646.","phaseId":"teacher_sync","minutes":0,"category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629","curriculumNodeIds":[],"existingTask":{"id":7,"title":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","status":"todo","confidence":"strong","dueAt":"2026-12-09T09:37:48.000Z"},"priority":"critical","difficulty":"unknown","lessonSize":"small","difficultyBasis":"unknown","difficultyConfidence":"low","priorityScore":100,"priorityReason":"\u0627\u0645\u062A\u062D\u0627\u0646 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0645\u0637\u0644\u0648\u0628 \u0642\u0628\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u062A\u0627\u0644\u064A.","priorityEvidenceConfidence":"low","sourcePages":[],"scheduleState":"scheduled","dayIndex":2,"dateOffsetDays":1,"sourceTitle":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","sourceStepIndex":3,"segmentIndex":1,"segmentCount":1,"plannerTaskId":7,"plannerTaskStatus":"todo"},{"day":"\u0627\u0644\u062B\u0644\u0627\u062B\u0627\u0621\u060C \u0668 \u062F\u064A\u0633\u0645\u0628\u0631","title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","detail":"\u0627\u0644\u062A\u0631\u0643\u064A\u0632 \u0639\u0644\u0649 Vocabulary \u0648Reading & Skills","phaseId":"backlog","minutes":0,"category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629","curriculumNodeIds":[],"existingTask":{"id":2,"title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","status":"todo","confidence":"exact","dueAt":"2026-12-08T20:00:00.000Z"},"priority":"high","difficulty":"unknown","lessonSize":"unknown","difficultyBasis":"unknown","difficultyConfidence":"low","priorityScore":80,"priorityReason":"\u0627\u0644\u062A\u0632\u0627\u0645 \u0645\u0641\u062A\u0648\u062D \u0645\u0633\u062C\u0644 \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0645\u0647\u0627\u0645\u0643.","priorityEvidenceConfidence":"low","sourcePages":[],"scheduleState":"scheduled","dayIndex":1,"dateOffsetDays":0,"sourceTitle":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","sourceStepIndex":4,"segmentIndex":1,"segmentCount":1,"plannerTaskId":2,"plannerTaskStatus":"todo"}],"habits":[{"title":"\u062A\u062D\u062F\u064A\u062B \u062D\u0627\u0644\u0629 \u0643\u0644 \u062F\u0631\u0633 \u0641\u0648\u0631 \u0625\u0646\u0647\u0627\u0626\u0647","cue":"\u0628\u0639\u062F \u0625\u0643\u0645\u0627\u0644 \u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0634\u0631\u062D \u0623\u0648 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0645\u0646 \u0627\u0644\u0645\u0635\u062F\u0631"}],"memorySnapshot":{"version":2,"capturedAt":"2026-12-08T09:50:02.803Z","student":{"educationSystem":"baccalaureate","gradeYear":"\u0627\u0644\u0635\u0641 \u0627\u0644\u062B\u0627\u0646\u064A \u0627\u0644\u062B\u0627\u0646\u0648\u064A \u2013 \u062F\u0641\u0639\u0629 2027","track":"\u0627\u0644\u0647\u0646\u062F\u0633\u0629 \u0648\u0639\u0644\u0648\u0645 \u0627\u0644\u062D\u0627\u0633\u0628","subjectIds":["ARB_G2_BAC","ENG1_G2_BAC","HIS_G2_BAC","PROG_AI_G2_BAC"]},"studyConditions":{"dailyMinutes":null,"daysPerWeek":null,"energyLevel":"unknown","moraleLevel":"unknown","resourceConstraints":""},"curriculumEvidence":[{"kind":"student_frontier","subjectId":"ARB_G2_BAC","branchId":"ARB_NAHW","value":"ARB_U1_N2","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"student_frontier","subjectId":"ARB_G2_BAC","branchId":"ARB_BALAGHA","value":"ARB_C04_KHABARI_ENSHAEI","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"student_frontier","subjectId":"ARB_G2_BAC","branchId":"ARB_TEXTS","value":"ARB_U1_L2","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"student_frontier","subjectId":"ENG1_G2_BAC","branchId":"ENG1_G2_BAC:Living Well in a Complex World","value":"ENG_U1_SEC_A_T2","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"student_frontier","subjectId":"HIS_G2_BAC","branchId":"HIS_G2_BAC:\u0645\u0635\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u0627\u0636\u064A \u0648\u0627\u0644\u062D\u0627\u0636\u0631","value":"HIS_U1_L1","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"student_frontier","subjectId":"PROG_AI_G2_BAC","branchId":"PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639","value":"PROG_1_2","provenance":{"source":"student_profile.learningCourseProgress","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}}],"learningSignals":[],"teacherSignals":[{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629 |\u062D\u0644\u0642\u0629 \u0666 \u0645\u0639 \u0645\u0633\u062A\u0631 \u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0645\u0639\u0637\u064A","affectedDate":null,"url":"https://www.youtube.com/watch?v=px1GDCRZdec"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-07T18:25:30.000Z","confidence":"medium","freshness":"fresh","ageDays":0}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0627\u0646\u062A \u0636\u0639\u064A\u0641 \u0648 \u0644\u0627 \u0645\u062A\u0633\u0648\u062D \u061F\u0665 \u062D\u0627\u062C\u0627\u062A \u0644\u0627\u0632\u0645 \u062A\u0644\u0627\u0642\u064A\u0647\u0627 \u0642\u0628\u0644  \u0645\u0627 \u062A\u063A\u064A\u0631 \u0645\u062F\u0631\u0633\u0643 .. \u0648 \u0627\u0644\u062E\u0627\u0645\u0633\u0647 \u0627\u0647\u0645\u0647\u0645","affectedDate":null,"url":"https://www.youtube.com/watch?v=xuoMBcCrntI"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-07T18:22:55.000Z","confidence":"medium","freshness":"fresh","ageDays":0}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0639\u0627\u064A\u0632 \u062A\u0636\u0639\u0641 \u062F\u0648\u0644\u0629\u061F \u0627\u0633\u062A\u0647\u062F\u0641 \u0634\u0628\u0627\u0628\u0647\u0627..","affectedDate":null,"url":"https://www.youtube.com/watch?v=HIVLzaaNBoM"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-06T19:35:08.000Z","confidence":"medium","freshness":"fresh","ageDays":1}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\\"\u0627\u0644\u0632\u0645\u0644\u0643\u0627\u0648\u064A \u0641\u0627\u0647\u0645 \u0643\u0648\u0631\u0629\u060C \u0648\u0627\u0644\u0623\u0647\u0644\u0627\u0648\u064A \u0623\u0647\u0644\u0627\u0648\u064A \u0628\u0627\u0644\u0641\u0637\u0631\u0629\\"  \u{1F9D0}\u0645\u0646 \u0628\u0648\u062F\u0643\u0627\u0633\u062A (\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629 )\u{1F399}\uFE0F","affectedDate":null,"url":"https://www.youtube.com/watch?v=9BYBgRHP19I"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-06T14:30:08.000Z","confidence":"medium","freshness":"fresh","ageDays":1}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0645\u0643\u0644\u0641\u064A\u0646 \u0646\u0641\u0633\u0646\u0627 50 \u062C\u0646\u064A\u0647 \u062A\u0645\u0646 \u0639\u0644\u0628\u0629 \u0643\u0634\u0631\u064A \u0639\u0634\u0627\u0646  \u0646\u0648\u0635\u0644\u0643 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0629..\u0645\u0646 \u0645\u0631\u0627\u062C\u0639\u0629 combo 3 - \u062C\u063A\u0631\u0627\u0641\u064A\u0627 - \u062A\u0627\u0644\u062A\u0629 \u062B\u0627\u0646\u0648\u064A","affectedDate":null,"url":"https://www.youtube.com/watch?v=lLWggj7QwM8"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-05T18:26:31.000Z","confidence":"medium","freshness":"fresh","ageDays":2}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0644\u0648 \u0627\u063A\u0633\u0644 \u0635\u062D\u0648\u0646 \u0628\u0631\u0629 \u0627\u062D\u0633\u0646 \u0645\u0627 \u0627\u0643\u0648\u0646 \u0645\u0647\u0646\u062F\u0633 \u0647\u0646\u0627..!","affectedDate":null,"url":"https://www.youtube.com/watch?v=LZXHGUbwgBs"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-05T15:34:13.000Z","confidence":"medium","freshness":"fresh","ageDays":2}},{"kind":"teacher_public_update","value":{"teacherId":"T_AR_MOHAMED_SALAH","teacherName":"\u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D","announcementType":"new_content","title":"\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0634\u0647\u0631\u064A\u0629 | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u0662\u0660\u0662\u0667 | \u0645\u0639 \u0623. \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u270C\u{1F3FB}","affectedDate":null,"url":"https://www.youtube.com/watch?v=Fusb6Nz-n6M"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-05T12:29:13.000Z","confidence":"medium","freshness":"fresh","ageDays":2}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0631\u0642\u0645 \u0661\u0661 \u0645\u0634 \u0633\u0628\u0627\u0643 \u0623\u0635\u0644\u0627\u064B.\u060C \u062C\u0645\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u062A\u062E\u062A\u0635\u0631 \u062D\u0643\u0627\u064A\u0627\u062A  \u0643\u062A\u064A\u0631..  \u0628\u0648\u062F\u0643\u0627\u0633\u062A (\u0645\u062D\u062F\u0634 \u0641\u0627\u0647\u0645 \u062D\u0627\u062C\u0629)\u{1F399}\uFE0F","affectedDate":null,"url":"https://www.youtube.com/watch?v=NRMB4VHTQ5Q"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-03T16:10:05.000Z","confidence":"medium","freshness":"fresh","ageDays":4}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0645\u0631\u0627\u062C\u0639\u0629 COMBO 3 \u{1F525} | \u062D\u0627\u062C\u0627\u062A \u0641\u064A \u0627\u0644\u062C\u063A\u0631\u0627\u0641\u064A\u0627 \u0644\u0627\u0632\u0645 \u062A\u0639\u0631\u0641\u0647\u0627 \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646! | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u2013 \u0645\u0633\u062A\u0631 \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","affectedDate":null,"url":"https://www.youtube.com/watch?v=i1KGPgOB44Y"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-03T16:00:30.000Z","confidence":"medium","freshness":"fresh","ageDays":4}},{"kind":"teacher_public_update","value":{"teacherId":"T_EN_MAHMOUD_RADWAN","teacherName":"\u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646","announcementType":"new_content","title":"\u0631\u062D\u0644\u0629 \u0627\u0644\u0628\u062D\u062B \u0639\u0646 \u0627\u0644\u0642\u0644\u0645 \u0627\u0644\u0627\u0632\u0631\u0642 .. \u062A\u0633\u0631\u064A\u0628 \u062D\u064A\u0627\u0629 \u0637\u0627\u0644\u0628 \u062B\u0627\u0646\u0648\u064A \u0648\u0628\u0643\u0627\u0644\u0648\u0631\u064A\u0627  \u{1F602} #\u0627\u0646\u062C\u0644\u0634\u0627\u0648\u064A #\u062D\u0643\u0627\u064A\u0627\u062A_\u0627\u0644\u0641\u0631\u0641\u0648\u0634","affectedDate":null,"url":"https://www.youtube.com/watch?v=hr5YsglxG9U"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-02T20:20:53.000Z","confidence":"medium","freshness":"fresh","ageDays":5}},{"kind":"teacher_public_update","value":{"teacherId":"T_EN_MAHMOUD_RADWAN","teacherName":"\u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646","announcementType":"new_content","title":"\u062A\u0641\u0627\u0635\u064A\u0644 \u0627\u0645\u062A\u062D\u0627\u0646 \u062A\u0627\u0646\u064A\u0629 \u0628\u0643\u0627\u0644\u0648\u0631\u064A\u0627 #\u0627\u0646\u062C\u0644\u0634\u0627\u0648\u064A","affectedDate":null,"url":"https://www.youtube.com/watch?v=-dn4FFZwLzw"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-02T17:24:54.000Z","confidence":"medium","freshness":"fresh","ageDays":5}},{"kind":"teacher_public_update","value":{"teacherId":"T_HIS_AHMED_GHONIEM","teacherName":"\u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","announcementType":"new_content","title":"\u0645\u0631\u0627\u062C\u0639\u0629 COMBO 3 \u{1F525} | \u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0628\u0630\u0643\u0627\u0621 \u0645\u0634 \u0628\u0627\u0644\u062D\u0641\u0638 | \u062B\u0627\u0644\u062B\u0629 \u062B\u0627\u0646\u0648\u064A \u2013 \u0645\u0633\u062A\u0631 \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645","affectedDate":null,"url":"https://www.youtube.com/watch?v=H9ggLt8Qyew"},"provenance":{"source":"teacher_public_updates","observedAt":"2026-12-02T16:00:09.000Z","confidence":"medium","freshness":"fresh","ageDays":5}}],"teacherSchedule":[{"kind":"teacher_class_schedule","subjectId":"ARB_G2_BAC","value":{"dayOfWeek":6,"startTime":"17:00"},"provenance":{"source":"student_profile.teacherSchedules","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"teacher_class_schedule","subjectId":"ARB_G2_BAC","value":{"dayOfWeek":2,"startTime":"18:30"},"provenance":{"source":"student_profile.teacherSchedules","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"teacher_class_schedule","subjectId":"ENG1_G2_BAC","value":{"dayOfWeek":0,"startTime":"19:00"},"provenance":{"source":"student_profile.teacherSchedules","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"teacher_class_schedule","subjectId":"HIS_G2_BAC","value":{"dayOfWeek":3,"startTime":"17:30"},"provenance":{"source":"student_profile.teacherSchedules","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}},{"kind":"teacher_class_schedule","subjectId":"PROG_AI_G2_BAC","value":{"dayOfWeek":4,"startTime":"20:00"},"provenance":{"source":"student_profile.teacherSchedules","observedAt":null,"confidence":"medium","freshness":"unknown","ageDays":null}}],"openTasks":[{"kind":"open_task","entityId":"6","value":{"title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","status":"todo","category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \xB7 \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629","priority":"high","estimatedMinutes":25,"dueAt":"2026-12-08T12:00:00.000Z","goalId":5},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:48:24.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"open_task","entityId":"1","value":{"title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","status":"todo","category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","priority":"high","estimatedMinutes":45,"dueAt":"2026-12-08T20:00:00.000Z","goalId":1},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:37:47.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"open_task","entityId":"2","value":{"title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","status":"todo","category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629","priority":"high","estimatedMinutes":35,"dueAt":"2026-12-08T20:00:00.000Z","goalId":1},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:37:47.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"open_task","entityId":"7","value":{"title":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","status":"todo","category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","priority":"high","estimatedMinutes":30,"dueAt":"2026-12-09T09:37:48.000Z","goalId":null},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:49:00.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"open_task","entityId":"3","value":{"title":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","status":"todo","category":"\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629","priority":"medium","estimatedMinutes":30,"dueAt":"2026-12-09T19:00:00.000Z","goalId":1},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:37:47.000Z","confidence":"high","freshness":"fresh","ageDays":0}}],"completedTasks":[{"kind":"completed_task","entityId":"4","value":{"title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]","status":"done","category":"\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A","priority":"low","estimatedMinutes":25,"dueAt":"2026-12-08T20:00:00.000Z","goalId":1},"provenance":{"source":"tasks","observedAt":"2026-12-08T09:37:47.000Z","confidence":"high","freshness":"fresh","ageDays":0}}],"calendar":[{"kind":"calendar_commitment","entityId":"task-6","value":{"title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","type":"task","startAt":"2026-12-08T12:00:00.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}},{"kind":"calendar_commitment","entityId":"task-1","value":{"title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","type":"task","startAt":"2026-12-08T20:00:00.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}},{"kind":"calendar_commitment","entityId":"task-2","value":{"title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","type":"task","startAt":"2026-12-08T20:00:00.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}},{"kind":"calendar_commitment","entityId":"task-4","value":{"title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u062F\u0631\u0633 \u0643\u064A\u0641 \u064A\u0639\u0645\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A [SIE:PROG_AI_G2_BAC:PROG_1_2]","type":"task","startAt":"2026-12-08T20:00:00.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}},{"kind":"calendar_commitment","entityId":"task-7","value":{"title":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","type":"task","startAt":"2026-12-09T09:37:48.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}},{"kind":"calendar_commitment","entityId":"task-3","value":{"title":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","type":"task","startAt":"2026-12-09T19:00:00.000Z","endAt":null,"allDay":true},"provenance":{"source":"calendar_events","observedAt":null,"confidence":"high","freshness":"unknown","ageDays":null}}],"activeGoals":[{"kind":"active_goal","entityId":"1","value":{"title":"\u0625\u0646\u0647\u0627\u0621 \u0648\u062D\u062F\u0629 \u0627\u0644\u0646\u062D\u0648 \u0627\u0644\u062B\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0629","targetDate":null,"progress":25},"provenance":{"source":"goals","observedAt":"2026-12-08T09:37:47.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"active_goal","entityId":"2","value":{"title":"\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629","targetDate":null,"progress":0},"provenance":{"source":"goals","observedAt":"2026-12-08T09:46:56.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"active_goal","entityId":"5","value":{"title":"\u0645\u0647\u0645\u0629: \u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","targetDate":"2026-12-08T12:00:00.000Z","progress":0},"provenance":{"source":"goals","observedAt":"2026-12-08T09:48:24.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"active_goal","entityId":"4","value":{"title":"\u0645\u0647\u0645\u0629: \u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","targetDate":"2026-12-08T20:00:00.000Z","progress":0},"provenance":{"source":"goals","observedAt":"2026-12-08T09:48:24.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"active_goal","entityId":"6","value":{"title":"\u0645\u0647\u0645\u0629: \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","targetDate":"2026-12-08T20:00:00.000Z","progress":0},"provenance":{"source":"goals","observedAt":"2026-12-08T09:46:56.000Z","confidence":"high","freshness":"fresh","ageDays":0}},{"kind":"active_goal","entityId":"3","value":{"title":"\u0645\u0647\u0645\u0629: \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","targetDate":"2026-12-09T19:00:00.000Z","progress":0},"provenance":{"source":"goals","observedAt":"2026-12-08T09:46:56.000Z","confidence":"high","freshness":"fresh","ageDays":0}}],"routines":[],"availableBooks":[],"sourceCoverage":{"profileAvailable":true,"taskRecords":6,"calendarRecords":6,"teacherScheduleRecords":5,"curriculumFrontierRecords":6,"routineRecords":0}},"strategy":{"version":1,"baseline":{"createdAt":"2026-12-08T09:46:56.452Z","title":"\u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629","summary":"\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0641\u0639\u0644\u064A: 0 \u0646\u0642\u0637\u0629 \u0645\u0624\u0643\u062F\u0629\u061B \u0623\u064F\u062F\u0631\u062C 0 \u0645\u0646\u0647\u0627 \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0643\u0644 \u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0645\u0624\u0643\u062F \u0623\u064F\u062F\u0631\u062C\u062A \u0641\u064A \u0627\u0644\u062E\u0637\u0629. \u0645\u0648\u0627\u0636\u0639 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\u0629: 3 \u062F\u0631\u0633\u064B\u0627 \u062F\u0627\u062E\u0644 \u0646\u0637\u0627\u0642 \u0634\u0631\u062D \u0627\u0644\u0645\u062F\u0631\u0633 \u062A\u062D\u062A\u0627\u062C \u062A\u0623\u0643\u064A\u062F \u0645\u0648\u0636\u0639 \u0627\u0644\u0637\u0627\u0644\u0628 \u0642\u0628\u0644 \u0627\u062D\u062A\u0633\u0627\u0628\u0647\u0627 \u0636\u0645\u0646 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645. \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0645\u062D\u062A\u0648\u0649: 0. \u0644\u0627 \u062A\u0633\u062A\u0628\u062F\u0644 \u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0639\u0627\u062F\u064A\u0629 \u0625\u0644\u0627 \u0645\u0631\u0627\u062C\u0639\u0629 \u0641\u064A\u062F\u064A\u0648 \u0639\u0627\u0644\u064A\u0629 \u0627\u0644\u062B\u0642\u0629 \u062A\u0637\u0627\u0628\u0642 \u062F\u0631\u0633\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0628\u0623\u0646\u0647 \u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629. \u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0647\u0630\u0647 \u0627\u0644\u062E\u0637\u0629 \u0639\u0628\u0631 \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0627\u0644\u0623\u0643\u0627\u062F\u064A\u0645\u064A \u0627\u0644\u062D\u062A\u0645\u064A \u0627\u0644\u0645\u062D\u0644\u064A (\u0628\u062F\u0648\u0646 \u0627\u0633\u062A\u062F\u0639\u0627\u0621 \u0646\u0645\u0627\u0630\u062C \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u0639\u062F\u0645 \u062A\u0641\u0639\u064A\u0644 \u0645\u0641\u0627\u062A\u064A\u062D\u0647\u0627). \u0627\u0644\u062C\u062F\u0648\u0644 \u064A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639\u0627\u062A (\u0628\u062F\u0648\u0646 \u0641\u0631\u0636","steps":[{"key":"task:3","title":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ]","dayIndex":2,"priority":"medium","phaseId":"backlog","deferred":false},{"key":"task:5","title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","dayIndex":1,"priority":"critical","phaseId":"teacher_sync","deferred":false},{"key":"task:1","title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","dayIndex":1,"priority":"critical","phaseId":"teacher_sync","deferred":false},{"key":"task:2","title":"\u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0648\u062A\u0641\u0643\u064A\u0643 \u0627\u0644\u0639\u0627\u0626\u0642 [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]","dayIndex":1,"priority":"high","phaseId":"backlog","deferred":false}]},"revision":{"number":2,"createdAt":"2026-12-08T09:50:02.973Z","status":"adapted","headline":"\u062A\u0639\u062F\u064A\u0644 \u0639\u0627\u062C\u0644 \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0627\u0645\u062A\u062D\u0627\u0646","rationale":"\u0627\u062D\u062A\u0641\u0638\u0646\u0627 \u0628\u0646\u0633\u062E\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629\u060C \u0648\u0642\u0627\u0631\u0646\u0651\u0627\u0647\u0627 \u0628\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062D\u0627\u0644\u064A. \u0633\u0628\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644: \u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627\u060C \u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644.","hasPreviousVersion":true,"triggers":[{"code":"exam_imminent","label":"\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627","detail":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."},{"code":"student_obstacle","label":"\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644","detail":"\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"}],"diff":{"added":[{"key":"task:7","title":"\u062A\u062B\u0628\u064A\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u0637\u0646\u0627\u0628 \u0648\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0642\u0628\u0644 \u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0639\u0631\u0628\u064A","dayIndex":2,"priority":"critical","phaseId":"teacher_sync","deferred":false}],"removed":[],"rescheduled":[],"reprioritized":[],"deferred":[],"preservedCount":4}},"history":[{"number":0,"createdAt":"2026-12-08T09:46:56.452Z","status":"baseline","headline":"\u0646\u0642\u0637\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629 \u2014 \u0627\u0644\u062E\u0637\u0629 \u0623\u064F\u0646\u0634\u0626\u062A \u0645\u0646 \u0648\u0636\u0639\u0643 \u0627\u0644\u062D\u0627\u0644\u064A","rationale":"\u062F\u064A \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629 \u0627\u0644\u062A\u064A \u0633\u0646\u0642\u064A\u0633 \u0639\u0644\u064A\u0647\u0627 \u0623\u064A \u062A\u0639\u062F\u064A\u0644 \u0644\u0627\u062D\u0642. \u062A\u0645 \u0627\u062D\u062A\u0633\u0627\u0628 \u0627\u0644\u0625\u0634\u0627\u0631\u0627\u062A \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0639\u0646\u062F \u0625\u0646\u0634\u0627\u0626\u0647\u0627\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0646\u0633\u062E\u0629 \u0623\u0642\u062F\u0645 \u0646\u062F\u0651\u0639\u064A \u0627\u0644\u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0647\u0627.","hasPreviousVersion":false,"triggers":[{"code":"exam_imminent","label":"\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627","detail":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ] \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."},{"code":"student_obstacle","label":"\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644","detail":"\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"}],"diff":{"added":[],"removed":[],"rescheduled":[],"reprioritized":[],"deferred":[],"preservedCount":0}},{"number":1,"createdAt":"2026-12-08T09:48:24.131Z","status":"adapted","headline":"\u062A\u0639\u062F\u064A\u0644 \u0639\u0627\u062C\u0644 \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0627\u0645\u062A\u062D\u0627\u0646","rationale":"\u0627\u062D\u062A\u0641\u0638\u0646\u0627 \u0628\u0646\u0633\u062E\u0629 \u0627\u0644\u0628\u062F\u0627\u064A\u0629\u060C \u0648\u0642\u0627\u0631\u0646\u0651\u0627\u0647\u0627 \u0628\u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u062D\u0627\u0644\u064A. \u0633\u0628\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644: \u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627\u060C \u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644.","hasPreviousVersion":true,"triggers":[{"code":"exam_imminent","label":"\u0627\u0645\u062A\u062D\u0627\u0646 \u063A\u062F\u064B\u0627","detail":"\u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629 \u0648\u062D\u0644 \u0623\u0633\u0626\u0644\u0629 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A [SIE:ARB_G2_BAC:ARB_C18_IJAZ] \u2014 2026-12-09. \u0623\u0639\u0627\u062F \u0627\u0644\u0645\u062D\u0631\u0643 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0644\u0644\u0627\u0633\u062A\u0639\u062F\u0627\u062F \u0644\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0642\u0631\u064A\u0628."},{"code":"student_obstacle","label":"\u0639\u0627\u0626\u0642 \u0645\u0633\u062C\u0644","detail":"\u062A\u0646\u0638\u064A\u0645 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0627\u0644\u0634\u0647\u0631\u064A\u0629"}],"diff":{"added":[{"key":"task:6","title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","dayIndex":1,"priority":"critical","phaseId":"teacher_sync","deferred":false}],"removed":[{"key":"task:5","title":"\u0645\u062A\u0637\u0644\u0628 \u0645\u0627 \u0642\u0628\u0644 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0641\u064A \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629: \u0625\u062A\u0645\u0627\u0645 \u0648\u0627\u062C\u0628 \u0627\u0644\u0645\u062F\u0631\u0633 \u0642\u0628\u0644 \xABVocabulary\xBB","dayIndex":1,"priority":"critical","phaseId":"teacher_sync","deferred":false}],"rescheduled":[],"reprioritized":[{"key":"task:1","title":"\u0645\u0630\u0627\u0643\u0631\u0629 \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641 \u0648\u062D\u0644 \u0627\u0644\u0648\u0627\u062C\u0628 [SIE:ARB_G2_BAC:ARB_U2_N1]","dayIndex":1,"priority":"high","phaseId":"backlog","deferred":false}],"deferred":[],"preservedCount":2}}]}}',
          createdAt: "2026-12-08T09:46:56.000Z"
        }
      ],
      meta: {
        values: {
          "0.createdAt": [
            "Date"
          ]
        }
      }
    },
    "plans.generationProgress": {
      json: null
    },
    "ai.inbox": {
      json: {
        items: [],
        unreadCount: 0
      }
    },
    "ai.threads": {
      json: null
    },
    "ai.activity": {
      json: {
        active: [
          {
            id: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            events: [
              {
                stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
                detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
                status: "complete",
                updatedAt: 1796742277752
              },
              {
                stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
                detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
                status: "active",
                updatedAt: 1796742277752
              }
            ],
            startedAt: 1796742277711,
            updatedAt: 1796742277752,
            completedAt: null
          }
        ],
        recent: []
      }
    },
    "teacherClassFollowups.due": {
      json: []
    },
    "teacherDirectory.list": {
      json: null
    },
    "teacherDirectory.facts": {
      json: null
    },
    "teachers.recommendReviews": {
      json: null
    },
    "reminders.settings": {
      json: {
        id: null,
        userId: 1,
        enabled: false,
        dailyTime: "08:00",
        timezone: "UTC",
        scheduleCronTaskUid: null,
        nextExecutionAt: null,
        lastDeliveredDate: null
      }
    },
    "reminders.notifications": {
      json: []
    },
    "notes.list": {
      json: [
        {
          id: 1,
          userId: 1,
          title: "\u0645\u0644\u062E\u0635 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u0645\u0646\u0648\u0639 \u0645\u0646 \u0627\u0644\u0635\u0631\u0641",
          content: "\u0635\u064A\u063A\u0629 \u0645\u0646\u062A\u0647\u0649 \u0627\u0644\u062C\u0645\u0648\u0639 + \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0627\u0644\u0645\u062E\u062A\u0648\u0645\u0629 \u0628\u0623\u0644\u0641 \u0627\u0644\u062A\u0623\u0646\u064A\u062B \u0627\u0644\u0645\u0642\u0635\u0648\u0631\u0629 \u0623\u0648 \u0627\u0644\u0645\u0645\u062F\u0648\u062F\u0629 + \u0627\u0644\u0623\u0639\u0644\u0627\u0645 \u0627\u0644\u0623\u0639\u062C\u0645\u064A\u0629.",
          template: "sq3r",
          tags: "\u0627\u0644\u0646\u062D\u0648,\u0627\u0644\u0645\u0631\u0627\u062C\u0639\u0629",
          isPinned: true,
          bookId: null,
          chapterId: null,
          taskId: null,
          goalId: null,
          createdAt: "2026-12-08T09:37:47.000Z",
          updatedAt: "2026-12-08T09:37:47.000Z"
        }
      ],
      meta: {
        values: {
          "0.createdAt": [
            "Date"
          ],
          "0.updatedAt": [
            "Date"
          ]
        }
      }
    },
    "progress.list": {
      json: {
        records: [
          {
            id: 4,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_BALAGHA",
            nodeId: "ARB_C04_KHABARI_ENSHAEI",
            state: "awaiting_exam",
            legacyState: "watched_only",
            homeworkCompleted: true,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 6,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_EXPRESSION",
            nodeId: "ARB_EXP_U1_INFO_PARAGRAPH",
            state: "not_started",
            legacyState: "not_started",
            homeworkCompleted: false,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 5,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_TEXTS",
            nodeId: "ARB_U1_L2",
            state: "in_progress",
            legacyState: "watched_only",
            homeworkCompleted: false,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 1,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_NAHW",
            nodeId: "ARB_U1_N1",
            state: "confirmed_mastery",
            legacyState: "completed",
            homeworkCompleted: true,
            examPassed: true,
            masteryConfirmed: true,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 2,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_NAHW",
            nodeId: "ARB_U1_N2",
            state: "completed",
            legacyState: "completed",
            homeworkCompleted: true,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 3,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_NAHW",
            nodeId: "ARB_U2_N1",
            state: "awaiting_homework",
            legacyState: "needs_review",
            homeworkCompleted: false,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 17,
            userId: 1,
            subjectId: "ARB_G2_BAC",
            branchId: "ARB_NAHW",
            nodeId: "ARB_U2_N3",
            state: "completed",
            legacyState: "studied",
            homeworkCompleted: false,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: null,
            source: "canonical_detail_sheet",
            createdAt: "2026-12-08T09:48:04.000Z",
            updatedAt: "2026-12-08T09:48:04.000Z"
          },
          {
            id: 7,
            userId: 1,
            subjectId: "ENG1_G2_BAC",
            branchId: "ENG1_G2_BAC:Living Well in a Complex World",
            nodeId: "ENG_U1_SEC_B_T1",
            state: "blocked",
            legacyState: "blocked",
            homeworkCompleted: false,
            examPassed: false,
            masteryConfirmed: false,
            blockerReason: "\u064A\u062D\u062A\u0627\u062C \u0645\u0631\u0627\u062C\u0639\u0629 \u0645\u0641\u0631\u062F\u0627\u062A \u0627\u0644\u0648\u062D\u062F\u0629 \u0642\u0628\u0644 \u0627\u0644\u0645\u062A\u0627\u0628\u0639\u0629",
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          },
          {
            id: 8,
            userId: 1,
            subjectId: "PROG_AI_G2_BAC",
            branchId: "PROG_AI_G2_BAC:\u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u0627\u0644\u0645\u062C\u062A\u0645\u0639",
            nodeId: "PROG_1_2",
            state: "completed",
            legacyState: "completed",
            homeworkCompleted: true,
            examPassed: true,
            masteryConfirmed: false,
            blockerReason: null,
            source: "seed_dev_student",
            createdAt: "2026-12-08T09:37:47.000Z",
            updatedAt: "2026-12-08T09:37:47.000Z"
          }
        ],
        canonicalStates: [
          "not_started",
          "in_progress",
          "completed",
          "blocked",
          "awaiting_homework",
          "awaiting_exam",
          "confirmed_mastery"
        ]
      },
      meta: {
        values: {
          "records.0.createdAt": [
            "Date"
          ],
          "records.0.updatedAt": [
            "Date"
          ],
          "records.1.createdAt": [
            "Date"
          ],
          "records.1.updatedAt": [
            "Date"
          ],
          "records.2.createdAt": [
            "Date"
          ],
          "records.2.updatedAt": [
            "Date"
          ],
          "records.3.createdAt": [
            "Date"
          ],
          "records.3.updatedAt": [
            "Date"
          ],
          "records.4.createdAt": [
            "Date"
          ],
          "records.4.updatedAt": [
            "Date"
          ],
          "records.5.createdAt": [
            "Date"
          ],
          "records.5.updatedAt": [
            "Date"
          ],
          "records.6.createdAt": [
            "Date"
          ],
          "records.6.updatedAt": [
            "Date"
          ],
          "records.7.createdAt": [
            "Date"
          ],
          "records.7.updatedAt": [
            "Date"
          ],
          "records.8.createdAt": [
            "Date"
          ],
          "records.8.updatedAt": [
            "Date"
          ]
        }
      }
    },
    "progress.summary": {
      json: {
        capturedAt: "2026-12-08T15:04:37.950Z",
        persistedRecordCount: 9,
        overall: {
          total: 159,
          notStarted: 154,
          inProgress: 1,
          completed: 2,
          blocked: 1,
          awaitingHomework: 0,
          awaitingExam: 1,
          confirmedMastery: 0
        },
        bySubject: [
          {
            subjectId: "ARB_G2_BAC",
            nameAr: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
            total: 31,
            notStarted: 28,
            inProgress: 1,
            completed: 1,
            blocked: 0,
            awaitingHomework: 0,
            awaitingExam: 1,
            confirmedMastery: 0
          },
          {
            subjectId: "ENG1_G2_BAC",
            nameAr: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629",
            total: 81,
            notStarted: 80,
            inProgress: 0,
            completed: 0,
            blocked: 1,
            awaitingHomework: 0,
            awaitingExam: 0,
            confirmedMastery: 0
          },
          {
            subjectId: "HIS_G2_BAC",
            nameAr: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E",
            total: 24,
            notStarted: 24,
            inProgress: 0,
            completed: 0,
            blocked: 0,
            awaitingHomework: 0,
            awaitingExam: 0,
            confirmedMastery: 0
          },
          {
            subjectId: "PROG_AI_G2_BAC",
            nameAr: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
            total: 23,
            notStarted: 22,
            inProgress: 0,
            completed: 1,
            blocked: 0,
            awaitingHomework: 0,
            awaitingExam: 0,
            confirmedMastery: 0
          }
        ]
      }
    },
    "ai.threads.list": {
      json: []
    },
    "ai.capabilities": {
      json: {
        youtubeMonitoring: false,
        teacherVideoAnalysis: false,
        proactiveInbox: true
      }
    }
  },
  bookDetails: {},
  aiHistories: {
    default: {
      json: [
        {
          id: 89,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u2014 \u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
          metadata: {
            activityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796742277711,
            updatedAt: 1796742277752,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796742277752
            }
          },
          createdAt: "2026-12-08T15:04:37.000Z"
        },
        {
          id: 88,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u2014 \u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
          metadata: {
            activityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796742277711,
            updatedAt: 1796742277747,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796742277747
            }
          },
          createdAt: "2026-12-08T15:04:37.000Z"
        },
        {
          id: 87,
          eventType: "ai.activity.started",
          entityType: "ai_activity",
          entityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
          metadata: {
            activityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
            error: null,
            startedAt: 1796742277711,
            updatedAt: 1796742277711,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
              status: "active",
              updatedAt: 1796742277711
            }
          },
          createdAt: "2026-12-08T15:04:37.000Z"
        },
        {
          id: 86,
          eventType: "ai.background.started",
          entityType: "ai_background",
          entityId: "90c5dcf6-6b11-4346-b6bc-02ab4965f7de",
          summary: "\u0628\u062F\u0623 StudyFlow \u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u064A\u0646 \u0628\u062D\u062B\u064B\u0627 \u0639\u0646 \u0645\u062D\u062A\u0648\u0649 \u062C\u062F\u064A\u062F.",
          metadata: {
            kind: "teacher_monitor",
            status: "running"
          },
          createdAt: "2026-12-08T15:04:37.000Z"
        },
        {
          id: 85,
          eventType: "ai.activity.completed",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "complete",
            stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723403059,
            completedAt: 1796723403059,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "complete",
              updatedAt: 1796723403059
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 84,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645",
            detail: "\u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402933,
            completedAt: null,
            event: {
              stage: "\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645",
              detail: "\u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
              status: "active",
              updatedAt: 1796723402933
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 83,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u062E\u0637\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644 \u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u0648\u0623\u0635\u0628\u062D\u062A \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402933,
            completedAt: null,
            event: {
              stage: "\u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u062E\u0637\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644 \u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u0648\u0623\u0635\u0628\u062D\u062A \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629.",
              status: "active",
              updatedAt: 1796723402933
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 82,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062D\u0641\u0638 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u062D\u0641\u0638 \u0627\u0644\u062E\u0637\u0629 \u0642\u0628\u0644 \u0639\u0631\u0636\u0647\u0627 \u0623\u0648 \u0645\u0632\u0627\u0645\u0646\u062A\u0647\u0627 \u0645\u0639 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402933,
            completedAt: null,
            event: {
              stage: "\u062D\u0641\u0638 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u062D\u0641\u0638 \u0627\u0644\u062E\u0637\u0629 \u0642\u0628\u0644 \u0639\u0631\u0636\u0647\u0627 \u0623\u0648 \u0645\u0632\u0627\u0645\u0646\u062A\u0647\u0627 \u0645\u0639 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "active",
              updatedAt: 1796723402933
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 81,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402855,
            completedAt: null,
            event: {
              stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "active",
              updatedAt: 1796723402855
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 80,
          eventType: "ai.background.completed",
          entityType: "ai_background",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            kind: "daily_plan",
            status: "complete",
            rebuilt: true,
            taskCount: 5
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 79,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0628\u0646\u0627\u0621 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u0631\u0633\u0644 \u0627\u0644\u0633\u064A\u0627\u0642 \u0627\u0644\u0645\u062C\u0645\u0651\u0639 \u0625\u0644\u0649 \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u062E\u0637\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402834,
            completedAt: null,
            event: {
              stage: "\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0628\u0646\u0627\u0621 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u0631\u0633\u0644 \u0627\u0644\u0633\u064A\u0627\u0642 \u0627\u0644\u0645\u062C\u0645\u0651\u0639 \u0625\u0644\u0649 \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u062E\u0637\u0629.",
              status: "active",
              updatedAt: 1796723402834
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 78,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0646\u0647\u062C",
            detail: "\u064A\u0631\u0628\u0637 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0628\u0641\u0647\u0631\u0633 \u0627\u0644\u0645\u0646\u0647\u062C \u0648\u0645\u0648\u0636\u0639\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402827,
            completedAt: null,
            event: {
              stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0646\u0647\u062C",
              detail: "\u064A\u0631\u0628\u0637 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0628\u0641\u0647\u0631\u0633 \u0627\u0644\u0645\u0646\u0647\u062C \u0648\u0645\u0648\u0636\u0639\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633.",
              status: "active",
              updatedAt: 1796723402827
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 77,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A",
            detail: "\u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402826,
            completedAt: null,
            event: {
              stage: "\u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A",
              detail: "\u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
              status: "active",
              updatedAt: 1796723402826
            }
          },
          createdAt: "2026-12-08T09:50:03.000Z"
        },
        {
          id: 76,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0625\u0639\u0627\u062F\u0629 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u062E\u0637\u0629",
            detail: "\u062A\u0645 \u0631\u0635\u062F \u062A\u063A\u064A\u064A\u0631 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0648\u0627\u0621\u0645\u0629\u061B \u064A\u062C\u0645\u0639 \u0627\u0644\u0622\u0646 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0627\u0644\u0641\u062C\u0648\u0627\u062A \u0648\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062A\u0627\u062D.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402825,
            completedAt: null,
            event: {
              stage: "\u0625\u0639\u0627\u062F\u0629 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u062E\u0637\u0629",
              detail: "\u062A\u0645 \u0631\u0635\u062F \u062A\u063A\u064A\u064A\u0631 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0648\u0627\u0621\u0645\u0629\u061B \u064A\u062C\u0645\u0639 \u0627\u0644\u0622\u0646 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0627\u0644\u0641\u062C\u0648\u0627\u062A \u0648\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062A\u0627\u062D.",
              status: "active",
              updatedAt: 1796723402825
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 75,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629",
            detail: "\u064A\u0642\u0627\u0631\u0646 \u0628\u0635\u0645\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0628\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0644\u062A\u062D\u062F\u064A\u062F \u0647\u0644 \u064A\u0644\u0632\u0645 \u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0626\u0647\u0627.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402770,
            completedAt: null,
            event: {
              stage: "\u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629",
              detail: "\u064A\u0642\u0627\u0631\u0646 \u0628\u0635\u0645\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0628\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0644\u062A\u062D\u062F\u064A\u062F \u0647\u0644 \u064A\u0644\u0632\u0645 \u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0626\u0647\u0627.",
              status: "active",
              updatedAt: 1796723402770
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 74,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402735,
            completedAt: null,
            event: {
              stage: "\u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
              status: "active",
              updatedAt: 1796723402735
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 73,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u2014 \u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0635\u0627\u0644\u062D\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u0645\u0639 \u062A\u0642\u062F\u0645\u0643",
            detail: "\u0631\u0627\u062C\u0639 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0627\u0644\u062A\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0647\u0627\u0645 \u0642\u062F\u064A\u0645\u0629 \u0645\u0624\u0647\u0644\u0629 \u0644\u0644\u0627\u0633\u062A\u0628\u0639\u0627\u062F\u060C \u0648\u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629 \u0645\u062D\u0641\u0648\u0638\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402735,
            completedAt: null,
            event: {
              stage: "\u0645\u0635\u0627\u0644\u062D\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u0645\u0639 \u062A\u0642\u062F\u0645\u0643",
              detail: "\u0631\u0627\u062C\u0639 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0627\u0644\u062A\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0647\u0627\u0645 \u0642\u062F\u064A\u0645\u0629 \u0645\u0624\u0647\u0644\u0629 \u0644\u0644\u0627\u0633\u062A\u0628\u0639\u0627\u062F\u060C \u0648\u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629 \u0645\u062D\u0641\u0648\u0638\u0629.",
              status: "active",
              updatedAt: 1796723402735
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 72,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u2014 \u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062C\u0645\u064A\u0639 \u0633\u064A\u0627\u0642 \u0627\u0644\u062F\u0631\u0627\u0633\u0629",
            detail: "\u064A\u062C\u0645\u0639 \u0645\u0644\u0641\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0627\u0644\u062A\u062E\u0637\u064A\u0637.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402703,
            completedAt: null,
            event: {
              stage: "\u062A\u062C\u0645\u064A\u0639 \u0633\u064A\u0627\u0642 \u0627\u0644\u062F\u0631\u0627\u0633\u0629",
              detail: "\u064A\u062C\u0645\u0639 \u0645\u0644\u0641\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0627\u0644\u062A\u062E\u0637\u064A\u0637.",
              status: "active",
              updatedAt: 1796723402703
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 71,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
            detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402701,
            completedAt: null,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
              detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
              status: "active",
              updatedAt: 1796723402701
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 70,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402699,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796723402699
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 69,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u062A\u062C\u0645\u064A\u0639 \u0633\u064A\u0627\u0642 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u2014 \u064A\u062C\u0645\u0639 \u0645\u0644\u0641\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0627\u0644\u062A\u062E\u0637\u064A\u0637.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402698,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796723402698
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 68,
          eventType: "ai.activity.started",
          entityType: "ai_activity",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A \u2014 \u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
          metadata: {
            activityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A",
            detail: "\u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
            error: null,
            startedAt: 1796723402683,
            updatedAt: 1796723402683,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A",
              detail: "\u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
              status: "active",
              updatedAt: 1796723402683
            }
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 67,
          eventType: "ai.background.started",
          entityType: "ai_background",
          entityId: "8000529d-055c-4699-8ba4-f21dde13ceea",
          summary: "\u0628\u062F\u0623 StudyFlow \u0645\u0631\u0627\u062C\u0639\u0629 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            kind: "daily_plan",
            status: "running"
          },
          createdAt: "2026-12-08T09:50:02.000Z"
        },
        {
          id: 66,
          eventType: "ai.activity.completed",
          entityType: "ai_activity",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "complete",
            stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
            error: null,
            startedAt: 1796723388468,
            updatedAt: 1796723388516,
            completedAt: 1796723388516,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
              status: "complete",
              updatedAt: 1796723388516
            }
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 65,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
            detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
            error: null,
            startedAt: 1796723388468,
            updatedAt: 1796723388516,
            completedAt: null,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
              detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
              status: "active",
              updatedAt: 1796723388516
            }
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 64,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796723388468,
            updatedAt: 1796723388512,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796723388512
            }
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 63,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796723388468,
            updatedAt: 1796723388509,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796723388509
            }
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 62,
          eventType: "ai.background.completed",
          entityType: "ai_background",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0631\u0635\u062F \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646.",
          metadata: {
            kind: "teacher_monitor",
            status: "complete"
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 61,
          eventType: "ai.activity.started",
          entityType: "ai_activity",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
          metadata: {
            activityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
            error: null,
            startedAt: 1796723388468,
            updatedAt: 1796723388468,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
              status: "active",
              updatedAt: 1796723388468
            }
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 60,
          eventType: "ai.background.started",
          entityType: "ai_background",
          entityId: "71a91361-a6a0-47ab-ae75-0c96e86a3b82",
          summary: "\u0628\u062F\u0623 StudyFlow \u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u064A\u0646 \u0628\u062D\u062B\u064B\u0627 \u0639\u0646 \u0645\u062D\u062A\u0648\u0649 \u062C\u062F\u064A\u062F.",
          metadata: {
            kind: "teacher_monitor",
            status: "running"
          },
          createdAt: "2026-12-08T09:49:48.000Z"
        },
        {
          id: 57,
          eventType: "ai.activity.completed",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "complete",
            stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723304223,
            completedAt: 1796723304223,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "complete",
              updatedAt: 1796723304223
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 56,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645",
            detail: "\u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723304064,
            completedAt: null,
            event: {
              stage: "\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645",
              detail: "\u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
              status: "active",
              updatedAt: 1796723304064
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 55,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u062E\u0637\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644 \u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u0648\u0623\u0635\u0628\u062D\u062A \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723304064,
            completedAt: null,
            event: {
              stage: "\u062A\u062C\u0647\u064A\u0632 \u0627\u0644\u062E\u0637\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644 \u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u0648\u0623\u0635\u0628\u062D\u062A \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629.",
              status: "active",
              updatedAt: 1796723304064
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 54,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u062E\u0637\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062D\u0641\u0638 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u062D\u0641\u0638 \u0627\u0644\u062E\u0637\u0629 \u0642\u0628\u0644 \u0639\u0631\u0636\u0647\u0627 \u0623\u0648 \u0645\u0632\u0627\u0645\u0646\u062A\u0647\u0627 \u0645\u0639 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723304064,
            completedAt: null,
            event: {
              stage: "\u062D\u0641\u0638 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u062D\u0641\u0638 \u0627\u0644\u062E\u0637\u0629 \u0642\u0628\u0644 \u0639\u0631\u0636\u0647\u0627 \u0623\u0648 \u0645\u0632\u0627\u0645\u0646\u062A\u0647\u0627 \u0645\u0639 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "active",
              updatedAt: 1796723304064
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 53,
          eventType: "ai.background.completed",
          entityType: "ai_background",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0627\u0643\u062A\u0645\u0644\u062A \u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            kind: "daily_plan",
            status: "complete",
            rebuilt: true,
            taskCount: 4
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 52,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303873,
            completedAt: null,
            event: {
              stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
              status: "active",
              updatedAt: 1796723303873
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 51,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0628\u0646\u0627\u0621 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
            detail: "\u064A\u0631\u0633\u0644 \u0627\u0644\u0633\u064A\u0627\u0642 \u0627\u0644\u0645\u062C\u0645\u0651\u0639 \u0625\u0644\u0649 \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u062E\u0637\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303853,
            completedAt: null,
            event: {
              stage: "\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0628\u0646\u0627\u0621 \u0627\u0644\u0645\u0633\u0648\u062F\u0629",
              detail: "\u064A\u0631\u0633\u0644 \u0627\u0644\u0633\u064A\u0627\u0642 \u0627\u0644\u0645\u062C\u0645\u0651\u0639 \u0625\u0644\u0649 \u0646\u0645\u0648\u0630\u062C \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0644\u062A\u0643\u0648\u064A\u0646 \u0627\u0644\u062E\u0637\u0629.",
              status: "active",
              updatedAt: 1796723303853
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 50,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0646\u0647\u062C",
            detail: "\u064A\u0631\u0628\u0637 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0628\u0641\u0647\u0631\u0633 \u0627\u0644\u0645\u0646\u0647\u062C \u0648\u0645\u0648\u0636\u0639\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303846,
            completedAt: null,
            event: {
              stage: "\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0646\u0647\u062C",
              detail: "\u064A\u0631\u0628\u0637 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0628\u0641\u0647\u0631\u0633 \u0627\u0644\u0645\u0646\u0647\u062C \u0648\u0645\u0648\u0636\u0639\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633.",
              status: "active",
              updatedAt: 1796723303846
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 49,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A",
            detail: "\u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303842,
            completedAt: null,
            event: {
              stage: "\u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A",
              detail: "\u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
              status: "active",
              updatedAt: 1796723303842
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 48,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0625\u0639\u0627\u062F\u0629 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u062E\u0637\u0629",
            detail: "\u062A\u0645 \u0631\u0635\u062F \u062A\u063A\u064A\u064A\u0631 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0648\u0627\u0621\u0645\u0629\u061B \u064A\u062C\u0645\u0639 \u0627\u0644\u0622\u0646 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0627\u0644\u0641\u062C\u0648\u0627\u062A \u0648\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062A\u0627\u062D.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303842,
            completedAt: null,
            event: {
              stage: "\u0625\u0639\u0627\u062F\u0629 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u062E\u0637\u0629",
              detail: "\u062A\u0645 \u0631\u0635\u062F \u062A\u063A\u064A\u064A\u0631 \u064A\u062D\u062A\u0627\u062C \u0625\u0644\u0649 \u0645\u0648\u0627\u0621\u0645\u0629\u061B \u064A\u062C\u0645\u0639 \u0627\u0644\u0622\u0646 \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0627\u062A \u0648\u0627\u0644\u0641\u062C\u0648\u0627\u062A \u0648\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u0645\u062A\u0627\u062D.",
              status: "active",
              updatedAt: 1796723303842
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 47,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629",
            detail: "\u064A\u0642\u0627\u0631\u0646 \u0628\u0635\u0645\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0628\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0644\u062A\u062D\u062F\u064A\u062F \u0647\u0644 \u064A\u0644\u0632\u0645 \u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0626\u0647\u0627.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303785,
            completedAt: null,
            event: {
              stage: "\u0645\u0642\u0627\u0631\u0646\u0629 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629",
              detail: "\u064A\u0642\u0627\u0631\u0646 \u0628\u0635\u0645\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0628\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0644\u062A\u062D\u062F\u064A\u062F \u0647\u0644 \u064A\u0644\u0632\u0645 \u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0626\u0647\u0627.",
              status: "active",
              updatedAt: 1796723303785
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 46,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u2014 \u064A\u0631\u0628\u0637 \u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u0629 \u0628\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0648\u064A\u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629 \u0628\u062F\u0644 \u062A\u0643\u0631\u0627\u0631\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303712,
            completedAt: null,
            event: {
              stage: "\u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
              status: "active",
              updatedAt: 1796723303712
            }
          },
          createdAt: "2026-12-08T09:48:24.000Z"
        },
        {
          id: 45,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0645\u0633\u0648\u062F\u0629 \u2014 \u064A\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u062F\u0631\u0648\u0633 \u0627\u0644\u0645\u0643\u062A\u0645\u0644\u0629\u060C \u0648\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0645\u062A\u0637\u0644\u0628\u0627\u062A\u060C \u0648\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0645\u0635\u0627\u0644\u062D\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u0645\u0639 \u062A\u0642\u062F\u0645\u0643",
            detail: "\u0631\u0627\u062C\u0639 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0627\u0644\u062A\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0647\u0627\u0645 \u0642\u062F\u064A\u0645\u0629 \u0645\u0624\u0647\u0644\u0629 \u0644\u0644\u0627\u0633\u062A\u0628\u0639\u0627\u062F\u060C \u0648\u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629 \u0645\u062D\u0641\u0648\u0638\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303712,
            completedAt: null,
            event: {
              stage: "\u0645\u0635\u0627\u0644\u062D\u0629 \u0627\u0644\u0645\u0647\u0627\u0645 \u0645\u0639 \u062A\u0642\u062F\u0645\u0643",
              detail: "\u0631\u0627\u062C\u0639 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0631\u062A\u0628\u0637\u0629 \u0628\u0627\u0644\u062A\u0642\u062F\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u061B \u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0647\u0627\u0645 \u0642\u062F\u064A\u0645\u0629 \u0645\u0624\u0647\u0644\u0629 \u0644\u0644\u0627\u0633\u062A\u0628\u0639\u0627\u062F\u060C \u0648\u0627\u0644\u0648\u0627\u062C\u0628\u0627\u062A \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629 \u0645\u062D\u0641\u0648\u0638\u0629.",
              status: "active",
              updatedAt: 1796723303712
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 44,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u2014 \u064A\u062C\u0645\u0639 \u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0638\u0631\u0648\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u062A\u062C\u0645\u064A\u0639 \u0633\u064A\u0627\u0642 \u0627\u0644\u062F\u0631\u0627\u0633\u0629",
            detail: "\u064A\u062C\u0645\u0639 \u0645\u0644\u0641\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0627\u0644\u062A\u062E\u0637\u064A\u0637.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303673,
            completedAt: null,
            event: {
              stage: "\u062A\u062C\u0645\u064A\u0639 \u0633\u064A\u0627\u0642 \u0627\u0644\u062F\u0631\u0627\u0633\u0629",
              detail: "\u064A\u062C\u0645\u0639 \u0645\u0644\u0641\u0643 \u0648\u0645\u0648\u0636\u0639 \u0627\u0644\u0645\u062F\u0631\u0633 \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0627\u0644\u062A\u062E\u0637\u064A\u0637.",
              status: "active",
              updatedAt: 1796723303673
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 43,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
            detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303671,
            completedAt: null,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
              detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
              status: "active",
              updatedAt: 1796723303671
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 42,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0645\u0648\u0627\u0621\u0645\u0629 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u0631\u0627\u062C\u0639 5 \u0645\u0648\u0639\u062F \u062D\u0635\u0629 \u0623\u0633\u0628\u0648\u0639\u064A\u064B\u0627 \u0645\u0633\u062C\u0644\u064B\u0627 \u0648\u064A\u0631\u0628\u0637 \u0627\u0644\u062A\u062D\u0636\u064A\u0631 \u0628\u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u0645\u0646 \u063A\u064A\u0631 \u0627\u0641\u062A\u0631\u0627\u0636 \u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0645\u062D\u0627\u0636\u0631\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0623\u0648 \u0645\u062F\u062A\u0647\u0627.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303667,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796723303667
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 41,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u2014 \u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303664,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796723303664
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 40,
          eventType: "ai.activity.started",
          entityType: "ai_activity",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629: \u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A \u2014 \u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
          metadata: {
            activityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
            kind: "daily_plan",
            title: "\u0625\u0639\u0627\u062F\u0629 \u062A\u0631\u062A\u064A\u0628 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A",
            detail: "\u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
            error: null,
            startedAt: 1796723303646,
            updatedAt: 1796723303646,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A",
              detail: "\u064A\u0631\u0627\u062C\u0639 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0648\u0645\u0648\u0636\u0639\u0643 \u0627\u0644\u062F\u0631\u0627\u0633\u064A \u0642\u0628\u0644 \u0627\u062A\u062E\u0627\u0630 \u0642\u0631\u0627\u0631 \u0628\u0625\u0639\u0627\u062F\u0629 \u0628\u0646\u0627\u0621 \u0627\u0644\u062E\u0637\u0629.",
              status: "active",
              updatedAt: 1796723303646
            }
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 39,
          eventType: "ai.background.started",
          entityType: "ai_background",
          entityId: "70ad7916-116f-4f7c-857d-1d118dfc3ee6",
          summary: "\u0628\u062F\u0623 StudyFlow \u0645\u0631\u0627\u062C\u0639\u0629 \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629 \u0648\u0645\u0648\u0627\u0636\u0639 \u0627\u0644\u062A\u0642\u062F\u0645 \u0648\u0627\u0644\u0645\u0647\u0627\u0645.",
          metadata: {
            kind: "daily_plan",
            status: "running"
          },
          createdAt: "2026-12-08T09:48:23.000Z"
        },
        {
          id: 38,
          eventType: "ai.activity.completed",
          entityType: "ai_activity",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "complete",
            stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
            error: null,
            startedAt: 1796723284343,
            updatedAt: 1796723284401,
            completedAt: 1796723284401,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
              status: "complete",
              updatedAt: 1796723284401
            }
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 37,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
            detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
            error: null,
            startedAt: 1796723284343,
            updatedAt: 1796723284401,
            completedAt: null,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
              detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
              status: "active",
              updatedAt: 1796723284401
            }
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 36,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796723284343,
            updatedAt: 1796723284389,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796723284389
            }
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 35,
          eventType: "ai.background.completed",
          entityType: "ai_background",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0631\u0635\u062F \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646.",
          metadata: {
            kind: "teacher_monitor",
            status: "complete"
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 34,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
          metadata: {
            activityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796723284343,
            updatedAt: 1796723284380,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796723284380
            }
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 33,
          eventType: "ai.activity.started",
          entityType: "ai_activity",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u2014 \u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
          metadata: {
            activityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
            error: null,
            startedAt: 1796723284343,
            updatedAt: 1796723284343,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u062A\u062D\u0642\u0642 StudyFlow \u0645\u0646 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645.",
              status: "active",
              updatedAt: 1796723284343
            }
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 32,
          eventType: "ai.background.started",
          entityType: "ai_background",
          entityId: "db7408ee-a22a-4879-92f6-a3342524ac1a",
          summary: "\u0628\u062F\u0623 StudyFlow \u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u064A\u0646 \u0628\u062D\u062B\u064B\u0627 \u0639\u0646 \u0645\u062D\u062A\u0648\u0649 \u062C\u062F\u064A\u062F.",
          metadata: {
            kind: "teacher_monitor",
            status: "running"
          },
          createdAt: "2026-12-08T09:48:04.000Z"
        },
        {
          id: 30,
          eventType: "ai.activity.completed",
          entityType: "ai_activity",
          entityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "complete",
            stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
            detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
            error: null,
            startedAt: 1796723216708,
            updatedAt: 1796723216737,
            completedAt: 1796723216737,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629",
              detail: "\u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
              status: "complete",
              updatedAt: 1796723216737
            }
          },
          createdAt: "2026-12-08T09:46:56.000Z"
        },
        {
          id: 29,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
            detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
            error: null,
            startedAt: 1796723216708,
            updatedAt: 1796723216736,
            completedAt: null,
            event: {
              stage: "\u0627\u0643\u062A\u0645\u0644 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A",
              detail: "\u0644\u0645 \u062A\u0638\u0647\u0631 \u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u062C\u062F\u064A\u062F\u0629. \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648 \u0627\u0644\u062A\u0641\u0635\u064A\u0644\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644 \u062D\u0627\u0644\u064A\u064B\u0627\u061B \u064A\u062D\u062A\u0627\u062C \u0645\u062A\u063A\u064A\u0631 GEMINI_API_KEY \u0641\u064A \u062E\u062F\u0645\u0629 Preview.",
              status: "active",
              updatedAt: 1796723216736
            }
          },
          createdAt: "2026-12-08T09:46:56.000Z"
        },
        {
          id: 28,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
            detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
            error: null,
            startedAt: 1796723216708,
            updatedAt: 1796723216734,
            completedAt: null,
            event: {
              stage: "\u0641\u062D\u0635 \u0627\u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629",
              detail: "\u064A\u0628\u062D\u062B \u0627\u0644\u0622\u0646 \u0641\u064A \u0642\u0646\u0648\u0627\u062A: \u0645\u062D\u0645\u062F \u0635\u0644\u0627\u062D\u060C \u0645\u062D\u0645\u0648\u062F \u0631\u0636\u0648\u0627\u0646\u060C \u0623\u062D\u0645\u062F \u063A\u0646\u064A\u0645\u060C \u0639\u0645\u0627\u062F \u0634\u0631\u0641\u060C \u0648\u064A\u062C\u0644\u0628 \u0623\u062D\u062F\u062B \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629.",
              status: "active",
              updatedAt: 1796723216734
            }
          },
          createdAt: "2026-12-08T09:46:56.000Z"
        },
        {
          id: 27,
          eventType: "ai.activity.progress",
          entityType: "ai_activity",
          entityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
          summary: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646: \u0627\u0643\u062A\u0645\u0644\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u2014 \u0627\u0643\u062A\u0645\u0644\u062A \u062F\u0648\u0631\u0629 \u0627\u0644\u0631\u0635\u062F \u0627\u0644\u0623\u0648\u0644\u064A. \u064A\u0633\u062A\u0645\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648\u0647\u0627\u062A \u0627\u0644\u0645\u0624\u0647\u0644\u0629 \u0641\u064A \u0627\u0644\u062E\u0644\u0641\u064A\u0629.",
          metadata: {
            activityId: "b1882ac1-9fd9-4471-8680-5193fbaf8e9d",
            kind: "teacher_monitor",
            title: "\u0627\u0644\u0631\u0635\u062F \u0627\u0644\u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            status: "running",
            stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
            detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
            error: null,
            startedAt: 1796723216708,
            updatedAt: 1796723216731,
            completedAt: null,
            event: {
              stage: "\u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0642\u0646\u0648\u0627\u062A \u0627\u0644\u0645\u062F\u0631\u0633\u064A\u0646",
              detail: "\u064A\u0641\u062D\u0635 \u0642\u0646\u0648\u0627\u062A YouTube \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0645\u062F\u0631\u0633\u064A\u0646 \u0627\u0644\u0630\u064A\u0646 \u0627\u062E\u062A\u0631\u062A\u0647\u0645\u060C \u062F\u0648\u0646 \u0627\u0644\u062D\u0627\u062C\u0629 \u0625\u0644\u0649 \u0637\u0644\u0628 \u0628\u062D\u062B \u0645\u0646\u0643.",
              status: "active",
              updatedAt: 1796723216731
            }
          },
          createdAt: "2026-12-08T09:46:56.000Z"
        }
      ],
      meta: {
        values: {
          "0.createdAt": [
            "Date"
          ],
          "1.createdAt": [
            "Date"
          ],
          "2.createdAt": [
            "Date"
          ],
          "3.createdAt": [
            "Date"
          ],
          "4.createdAt": [
            "Date"
          ],
          "5.createdAt": [
            "Date"
          ],
          "6.createdAt": [
            "Date"
          ],
          "7.createdAt": [
            "Date"
          ],
          "8.createdAt": [
            "Date"
          ],
          "9.createdAt": [
            "Date"
          ],
          "10.createdAt": [
            "Date"
          ],
          "11.createdAt": [
            "Date"
          ],
          "12.createdAt": [
            "Date"
          ],
          "13.createdAt": [
            "Date"
          ],
          "14.createdAt": [
            "Date"
          ],
          "15.createdAt": [
            "Date"
          ],
          "16.createdAt": [
            "Date"
          ],
          "17.createdAt": [
            "Date"
          ],
          "18.createdAt": [
            "Date"
          ],
          "19.createdAt": [
            "Date"
          ],
          "20.createdAt": [
            "Date"
          ],
          "21.createdAt": [
            "Date"
          ],
          "22.createdAt": [
            "Date"
          ],
          "23.createdAt": [
            "Date"
          ],
          "24.createdAt": [
            "Date"
          ],
          "25.createdAt": [
            "Date"
          ],
          "26.createdAt": [
            "Date"
          ],
          "27.createdAt": [
            "Date"
          ],
          "28.createdAt": [
            "Date"
          ],
          "29.createdAt": [
            "Date"
          ],
          "30.createdAt": [
            "Date"
          ],
          "31.createdAt": [
            "Date"
          ],
          "32.createdAt": [
            "Date"
          ],
          "33.createdAt": [
            "Date"
          ],
          "34.createdAt": [
            "Date"
          ],
          "35.createdAt": [
            "Date"
          ],
          "36.createdAt": [
            "Date"
          ],
          "37.createdAt": [
            "Date"
          ],
          "38.createdAt": [
            "Date"
          ],
          "39.createdAt": [
            "Date"
          ],
          "40.createdAt": [
            "Date"
          ],
          "41.createdAt": [
            "Date"
          ],
          "42.createdAt": [
            "Date"
          ],
          "43.createdAt": [
            "Date"
          ],
          "44.createdAt": [
            "Date"
          ],
          "45.createdAt": [
            "Date"
          ],
          "46.createdAt": [
            "Date"
          ],
          "47.createdAt": [
            "Date"
          ],
          "48.createdAt": [
            "Date"
          ],
          "49.createdAt": [
            "Date"
          ],
          "50.createdAt": [
            "Date"
          ],
          "51.createdAt": [
            "Date"
          ],
          "52.createdAt": [
            "Date"
          ],
          "53.createdAt": [
            "Date"
          ],
          "54.createdAt": [
            "Date"
          ],
          "55.createdAt": [
            "Date"
          ],
          "56.createdAt": [
            "Date"
          ],
          "57.createdAt": [
            "Date"
          ],
          "58.createdAt": [
            "Date"
          ],
          "59.createdAt": [
            "Date"
          ]
        }
      }
    }
  },
  teacherDirectoryBySubject: {
    ARB_G2_BAC: {
      json: []
    },
    ENG1_G2_BAC: {
      json: []
    },
    HIS_G2_BAC: {
      json: []
    },
    PROG_AI_G2_BAC: {
      json: []
    }
  }
};

// ../.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/worker-src.mjs
var MEM_STORE = /* @__PURE__ */ new Map();
var COOKIE_NAME = "sf_preview_sid";
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}
function makeSid() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function deserializeSnap(key) {
  const raw = seed_snapshot_default.procedures[key];
  if (!raw) return null;
  return esm_default.deserialize(raw);
}
function createInitialState() {
  const user = deserializeSnap("auth.me");
  const profile = deserializeSnap("studentProfile.get");
  const dashboardSummary = deserializeSnap("dashboard.summary");
  const dashboardAnalytics = deserializeSnap("dashboard.analytics");
  const tasks = deserializeSnap("tasks.list") || [];
  const goals = deserializeSnap("goals.list") || [];
  const routines = deserializeSnap("routines.list") || [];
  const calendar = deserializeSnap("calendar.list") || [];
  const books = deserializeSnap("books.list") || [];
  const learning = deserializeSnap("learning.get");
  const currentDailyPlan = deserializeSnap("plans.currentDaily");
  const plansList = deserializeSnap("plans.list") || [];
  const aiInbox = deserializeSnap("ai.inbox") || { items: [], unreadCount: 0 };
  const aiThreads = deserializeSnap("ai.threads.list") || [];
  const aiActivity = deserializeSnap("ai.activity") || { active: [], recent: [] };
  const aiCapabilities = deserializeSnap("ai.capabilities") || {
    youtubeMonitoring: false,
    teacherVideoAnalysis: false,
    proactiveInbox: true
  };
  const followups = deserializeSnap("teacherClassFollowups.due") || [];
  const remindersSettings = deserializeSnap("reminders.settings");
  const remindersNotifications = deserializeSnap("reminders.notifications") || [];
  const notes = deserializeSnap("notes.list") || [];
  const progressList = deserializeSnap("progress.list");
  const progressSummary = deserializeSnap("progress.summary");
  return {
    loggedIn: false,
    dirty: false,
    nextId: 500,
    lastUndoTask: null,
    user,
    profile,
    dashboardSummary,
    dashboardAnalytics,
    tasks,
    goals,
    routines,
    calendar,
    books,
    bookDetails: {},
    learning,
    activeExternalSession: null,
    currentDailyPlan,
    plansList,
    aiInbox,
    aiThreads,
    aiActivity,
    aiCapabilities,
    followups,
    remindersSettings,
    remindersNotifications,
    notes,
    progressList,
    progressSummary
  };
}
function syncDashboardSummary(state) {
  if (!state.dashboardSummary) return;
  const tasks = state.tasks || [];
  const completed = tasks.filter((t) => t.status === "done" || t.completed).length;
  const total = tasks.length;
  const pending = Math.max(0, total - completed);
  state.dashboardSummary.tasks = tasks.slice(0, 12);
  if (state.dashboardSummary.taskStats) {
    state.dashboardSummary.taskStats = {
      ...state.dashboardSummary.taskStats,
      total,
      completed,
      done: completed,
      pending,
      completionRate: total > 0 ? Math.round(completed / total * 100) : 0
    };
  }
  const goals = state.goals || [];
  state.dashboardSummary.goals = goals.slice(0, 8);
  if (state.dashboardSummary.goalStats) {
    const activeGoals = goals.filter((g) => g.status !== "completed" && g.status !== "archived").length;
    const completedGoals = goals.filter((g) => g.status === "completed").length;
    state.dashboardSummary.goalStats = {
      ...state.dashboardSummary.goalStats,
      total: goals.length,
      active: activeGoals,
      completed: completedGoals
    };
  }
  state.dashboardSummary.books = (state.books || []).slice(0, 6);
  state.dashboardSummary.routines = state.routines || [];
}
async function loadSession(sid, env) {
  if (sid) {
    if (env.PREVIEW_KV) {
      try {
        const raw = await env.PREVIEW_KV.get(`sess:${sid}`);
        if (raw) {
          const parsed = esm_default.parse(raw);
          MEM_STORE.set(sid, parsed);
          return parsed;
        }
      } catch {
      }
    }
    if (MEM_STORE.has(sid)) {
      return MEM_STORE.get(sid);
    }
  }
  return createInitialState();
}
async function saveSession(sid, state, env) {
  MEM_STORE.set(sid, state);
  if (env.PREVIEW_KV) {
    try {
      await env.PREVIEW_KV.put(`sess:${sid}`, esm_default.stringify(state), { expirationTtl: 604800 });
    } catch {
    }
  }
}
function buildOperationalReply(state, promptText) {
  const firstName = (state.user?.name || "\u0639\u0645\u0631").split(" ")[0];
  const pendingTasks = (state.tasks || []).filter((t) => t.status !== "done" && !t.completed);
  const doneCount = (state.tasks || []).length - pendingTasks.length;
  const topTask = pendingTasks[0]?.title || "\u0627\u0644\u0625\u064A\u062C\u0627\u0632 \u0641\u064A \u0627\u0644\u0628\u0644\u0627\u063A\u0629";
  const nextStep = state.currentDailyPlan?.plan?.steps?.[0]?.title || topTask;
  const q = (promptText || "").trim();
  return [
    `\u0623\u0647\u0644\u064B\u0627 \u064A\u0627 **${firstName}** \u2014 \u0628\u0646\u0627\u0621\u064B \u0639\u0644\u0649 \u062D\u0627\u0644\u062A\u0643 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u064A\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u0641\u064A StudyFlow:`,
    `- **\u0625\u0646\u062C\u0627\u0632 \u0627\u0644\u064A\u0648\u0645:** \u0623\u0643\u0645\u0644\u062A **${doneCount}** \u0645\u0646 \u0625\u062C\u0645\u0627\u0644\u064A **${(state.tasks || []).length}** \u0645\u0647\u0627\u0645 \u0645\u0633\u062C\u0644\u0629.`,
    `- **\u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0629 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629 \u0627\u0644\u0622\u0646:** \`${nextStep}\``,
    pendingTasks.length > 1 ? `- **\u0627\u0644\u0645\u0647\u0645\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u0628\u0639\u062F\u0647\u0627:** ${pendingTasks[1].title}` : `- \u062C\u0645\u064A\u0639 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u062A\u0628\u0642\u064A\u0629 \u062A\u062D\u062A \u0627\u0644\u0633\u064A\u0637\u0631\u0629 \u0648\u064A\u0645\u0643\u0646\u0643 \u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644 \u0644\u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0633\u0631\u064A\u0639\u0629.`,
    q ? `
### \u0628\u062E\u0635\u0648\u0635 \u0633\u0624\u0627\u0644\u0643: "${q.slice(0, 90)}"
\u0623\u0646\u0635\u062D\u0643 \u0628\u0627\u0644\u0628\u062F\u0621 \u0628\u062C\u0644\u0633\u0629 \u0645\u0631\u0643\u0651\u0632\u0629 \u0644\u0645\u062F\u0629 **35 \u062F\u0642\u064A\u0642\u0629** \u0639\u0644\u0649 \u0627\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0641\u064A \u062E\u0637\u0629 \u0627\u0644\u0645\u0630\u0627\u0643\u0631\u0629\u060C \u062B\u0645 \u062A\u0633\u062C\u064A\u0644 \u062A\u0642\u062F\u0645\u0643 \u0641\u064A **\u062E\u0631\u064A\u0637\u0629 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u062A\u0641\u0627\u0639\u0644\u064A\u0629 (3D)** \u062D\u062A\u0649 \u064A\u0639\u064A\u062F \u0645\u062D\u0631\u0643 \u0627\u0644\u062A\u062E\u0637\u064A\u0637 \u0645\u0648\u0627\u0632\u0646\u0629 \u0627\u0644\u0645\u062A\u0631\u0627\u0643\u0645 \u062A\u0644\u0642\u0627\u0626\u064A\u064B\u0627 \u0642\u0628\u0644 \u0645\u0648\u0639\u062F \u0627\u0644\u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0642\u0627\u062F\u0645.` : ""
  ].filter(Boolean).join("\n");
}
function handleProcedure(proc, input, state) {
  if (proc === "auth.me") {
    return state.loggedIn ? state.user : null;
  }
  if (proc === "auth.login") {
    const id = String(input?.identifier || "").trim().toLowerCase();
    const pass = String(input?.password || "");
    if (!id || !pass) {
      const err = new Error("\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631.");
      err.code = "BAD_REQUEST";
      throw err;
    }
    if ((id === "omar.student" || id === "+201012345678" || id === "01012345678") && pass !== "StudyFlow2026!") {
      const err = new Error("\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629. \u0627\u0633\u062A\u062E\u062F\u0645 \u0632\u0631 \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A \u0627\u0644\u0641\u0648\u0631\u064A \u0623\u0648 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 StudyFlow2026!");
      err.code = "UNAUTHORIZED";
      throw err;
    }
    state.loggedIn = true;
    state.dirty = true;
    return { success: true, user: state.user };
  }
  if (proc === "auth.register") {
    const name = String(input?.name || "\u0637\u0627\u0644\u0628 StudyFlow").trim();
    const phone = String(input?.phone || "+201000000000").trim();
    const username = String(input?.username || name.replace(/\s+/g, ".").toLowerCase() || "student").trim();
    state.user = {
      ...state.user,
      id: state.nextId++,
      name,
      phone,
      username,
      lastSignedIn: /* @__PURE__ */ new Date()
    };
    if (state.profile) {
      state.profile = { ...state.profile, studentName: name };
    }
    state.loggedIn = true;
    state.dirty = true;
    return { success: true, user: state.user };
  }
  if (proc === "auth.logout") {
    state.loggedIn = false;
    state.dirty = true;
    return { success: true };
  }
  if (proc === "auth.changePassword") {
    return { success: true };
  }
  if (proc === "auth.deleteAccount") {
    state.loggedIn = false;
    state.dirty = true;
    return { success: true };
  }
  if (!state.loggedIn) {
    const err = new Error("\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629.");
    err.code = "UNAUTHORIZED";
    throw err;
  }
  switch (proc) {
    case "studentProfile.get":
      return state.profile;
    case "studentProfile.complete":
      state.profile = { ...state.profile, ...input || {}, onboardingCompleted: true };
      state.dirty = true;
      return state.profile;
    case "studentProfile.completeWelcomeGuide":
      if (state.profile) state.profile.welcomeGuideCompleted = true;
      state.dirty = true;
      return { success: true };
    case "studentProfile.completeProgressPickerGuide":
      if (state.profile) state.profile.progressPickerGuideCompleted = true;
      state.dirty = true;
      return { success: true };
    case "studentProfile.markMonthlyExamCompleted":
    case "studentProfile.saveMonthlyExamScope":
    case "studentProfile.updateTeacherSelection":
      state.profile = { ...state.profile, ...input || {} };
      state.dirty = true;
      return { success: true, profile: state.profile };
    case "dashboard.summary":
      syncDashboardSummary(state);
      return state.dashboardSummary;
    case "dashboard.analytics":
      return state.dashboardAnalytics;
    case "tasks.list":
      return state.tasks;
    case "tasks.create": {
      const now = /* @__PURE__ */ new Date();
      const created = {
        id: state.nextId++,
        userId: state.user?.id || 1,
        title: input?.title || "\u0645\u0647\u0645\u0629 \u062F\u0631\u0627\u0633\u064A\u0629 \u062C\u062F\u064A\u062F\u0629",
        notes: input?.notes ?? null,
        category: input?.category || "\u0645\u0630\u0627\u0643\u0631\u0629",
        priority: input?.priority || "medium",
        status: "todo",
        completed: false,
        dueDate: input?.dueDate ? new Date(input.dueDate) : now,
        estimatedMinutes: input?.estimatedMinutes || 45,
        createdAt: now,
        updatedAt: now
      };
      state.tasks = [created, ...state.tasks || []];
      syncDashboardSummary(state);
      state.dirty = true;
      return created;
    }
    case "tasks.update": {
      state.tasks = (state.tasks || []).map(
        (t) => t.id === input?.id ? { ...t, ...input, updatedAt: /* @__PURE__ */ new Date() } : t
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return state.tasks.find((t) => t.id === input?.id) || { success: true };
    }
    case "tasks.toggle": {
      let updated = null;
      state.tasks = (state.tasks || []).map((t) => {
        if (t.id !== input?.id) return t;
        const nextDone = typeof input?.completed === "boolean" ? input.completed : t.status !== "done";
        updated = {
          ...t,
          status: nextDone ? "done" : "todo",
          completed: nextDone,
          completedAt: nextDone ? /* @__PURE__ */ new Date() : null,
          updatedAt: /* @__PURE__ */ new Date()
        };
        return updated;
      });
      syncDashboardSummary(state);
      state.dirty = true;
      return updated || { success: true };
    }
    case "tasks.delete": {
      const target = (state.tasks || []).find((t) => t.id === input?.id);
      if (target) state.lastUndoTask = target;
      state.tasks = (state.tasks || []).filter((t) => t.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "tasks.undo": {
      if (state.lastUndoTask) {
        state.tasks = [state.lastUndoTask, ...state.tasks || []];
        state.lastUndoTask = null;
        syncDashboardSummary(state);
        state.dirty = true;
      }
      return { success: true };
    }
    case "tasks.reportNotCompleted":
      return { success: true };
    case "goals.list":
      return state.goals;
    case "goals.create": {
      const now = /* @__PURE__ */ new Date();
      const g = {
        id: state.nextId++,
        userId: state.user?.id || 1,
        title: input?.title || "\u0647\u062F\u0641 \u062C\u062F\u064A\u062F",
        description: input?.description || null,
        category: input?.category || "\u062F\u0631\u0627\u0633\u0629",
        targetValue: input?.targetValue ?? 100,
        currentValue: input?.currentValue ?? 0,
        unit: input?.unit || "%",
        color: input?.color || "amber",
        status: "active",
        targetDate: input?.targetDate ? new Date(input.targetDate) : null,
        createdAt: now,
        updatedAt: now
      };
      state.goals = [g, ...state.goals || []];
      syncDashboardSummary(state);
      state.dirty = true;
      return g;
    }
    case "goals.update": {
      state.goals = (state.goals || []).map(
        (g) => g.id === input?.id ? { ...g, ...input, updatedAt: /* @__PURE__ */ new Date() } : g
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return state.goals.find((g) => g.id === input?.id) || { success: true };
    }
    case "goals.setStatus": {
      state.goals = (state.goals || []).map(
        (g) => g.id === input?.id ? { ...g, status: input?.status || "completed", updatedAt: /* @__PURE__ */ new Date() } : g
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "goals.delete": {
      state.goals = (state.goals || []).filter((g) => g.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "routines.list":
      return state.routines;
    case "routines.create": {
      const r = {
        id: state.nextId++,
        title: input?.title || "\u0631\u0648\u062A\u064A\u0646 \u064A\u0648\u0645\u064A",
        period: input?.period || "morning",
        items: (input?.items || []).map((it, idx) => ({
          id: state.nextId + idx,
          title: typeof it === "string" ? it : it.title,
          completed: false
        })),
        createdAt: /* @__PURE__ */ new Date()
      };
      state.nextId += 10;
      state.routines = [r, ...state.routines || []];
      syncDashboardSummary(state);
      state.dirty = true;
      return r;
    }
    case "routines.update": {
      state.routines = (state.routines || []).map((r) => r.id === input?.id ? { ...r, ...input } : r);
      state.dirty = true;
      return { success: true };
    }
    case "routines.toggleItem": {
      state.routines = (state.routines || []).map((r) => ({
        ...r,
        items: (r.items || []).map(
          (it) => it.id === input?.itemId ? { ...it, completed: !it.completed } : it
        )
      }));
      state.dirty = true;
      return { success: true };
    }
    case "routines.delete": {
      state.routines = (state.routines || []).filter((r) => r.id !== input?.id);
      state.dirty = true;
      return { success: true };
    }
    case "calendar.list":
      return state.calendar;
    case "calendar.create": {
      const ev = {
        id: state.nextId++,
        title: input?.title || "\u0645\u0648\u0639\u062F \u062F\u0631\u0627\u0633\u064A",
        type: input?.type || "study",
        date: input?.date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
        startTime: input?.startTime || "16:00",
        endTime: input?.endTime || "17:30",
        notes: input?.notes || null,
        createdAt: /* @__PURE__ */ new Date()
      };
      state.calendar = [ev, ...state.calendar || []];
      state.dirty = true;
      return ev;
    }
    case "calendar.update": {
      state.calendar = (state.calendar || []).map((ev) => ev.id === input?.id ? { ...ev, ...input } : ev);
      state.dirty = true;
      return { success: true };
    }
    case "calendar.delete": {
      state.calendar = (state.calendar || []).filter((ev) => ev.id !== input?.id);
      state.dirty = true;
      return { success: true };
    }
    case "books.list":
      return state.books;
    case "books.detail": {
      const bid = String(input?.id ?? "");
      if (state.bookDetails?.[bid]) return state.bookDetails[bid];
      const base = (state.books || []).find((b) => String(b.id) === bid);
      if (!base) return null;
      return { ...base, chapters: base.chapters || [], attachments: base.attachments || [] };
    }
    case "books.create": {
      const b = {
        id: state.nextId++,
        title: input?.title || "\u0643\u062A\u0627\u0628 \u062C\u062F\u064A\u062F",
        author: input?.author || null,
        subject: input?.subject || "\u062F\u0631\u0627\u0633\u0629",
        totalPages: input?.totalPages || 100,
        coverColor: input?.coverColor || "amber",
        progress: 0,
        notes: null,
        chapters: [],
        attachments: [],
        createdAt: /* @__PURE__ */ new Date()
      };
      state.books = [b, ...state.books || []];
      state.bookDetails[String(b.id)] = b;
      syncDashboardSummary(state);
      state.dirty = true;
      return b;
    }
    case "books.update": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).map((b) => String(b.id) === bid ? { ...b, ...input } : b);
      if (state.bookDetails[bid]) state.bookDetails[bid] = { ...state.bookDetails[bid], ...input };
      state.dirty = true;
      return { success: true };
    }
    case "books.delete": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).filter((b) => String(b.id) !== bid);
      delete state.bookDetails[bid];
      state.dirty = true;
      return { success: true };
    }
    case "books.addChapter": {
      const bid = String(input?.bookId ?? "");
      const detail = state.bookDetails[bid] || (state.books || []).find((b) => String(b.id) === bid);
      if (detail) {
        const ch = {
          id: state.nextId++,
          bookId: Number(bid),
          title: input?.title || "\u0641\u0635\u0644 \u062C\u062F\u064A\u062F",
          totalPages: input?.totalPages || 25,
          completedPages: 0,
          notes: null
        };
        detail.chapters = [...detail.chapters || [], ch];
        state.bookDetails[bid] = detail;
        state.dirty = true;
        return ch;
      }
      return { success: true };
    }
    case "books.updateChapter":
    case "books.updateChapterProgress":
    case "books.deleteChapter":
    case "books.uploadAttachment":
    case "books.deleteAttachment":
      return { success: true };
    case "learning.get":
      return {
        ...state.learning,
        activeExternalSession: state.activeExternalSession
      };
    case "learning.activeExternalSession":
      return state.activeExternalSession;
    case "learning.startExternalSession": {
      state.activeExternalSession = {
        id: state.nextId++,
        subjectId: input?.subjectId || "ARB_G2_BAC",
        branchId: input?.branchId || "",
        lessonNodeId: input?.lessonNodeId || input?.nodeId || "",
        startedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      state.dirty = true;
      return state.activeExternalSession;
    }
    case "learning.finishExternalSession": {
      state.activeExternalSession = null;
      state.dirty = true;
      return { success: true, durationMinutes: 25 };
    }
    case "learning.updateBranchFrontier":
    case "study.saveSubjectLessonProgress": {
      state.dirty = true;
      return { success: true };
    }
    case "learning.updateLessonLearningState": {
      try {
        const keyFor = { not_recorded: "notRecorded", not_watched: "notWatched", watched_only: "watchedOnly", studied: "studied", needs_review: "needsReview" };
        const subjectId = input && input.subjectId;
        const branchId = input && input.branchId;
        const nodeId = input && input.nodeId;
        const nextState = input && input.state;
        const bucket = state && state.learning && state.learning.lessonStateByBranch && state.learning.lessonStateByBranch[subjectId] && state.learning.lessonStateByBranch[subjectId][branchId];
        if (bucket && typeof bucket === "object" && nodeId && keyFor[nextState]) {
          const prevState = bucket.byNode && bucket.byNode[nodeId];
          if (prevState !== nextState) {
            const prevKey = keyFor[prevState];
            if (prevKey) bucket[prevKey] = Math.max(0, (bucket[prevKey] || 0) - 1);
            bucket[keyFor[nextState]] = (bucket[keyFor[nextState]] || 0) + 1;
            bucket.byNode = Object.assign({}, bucket.byNode || {}, { [nodeId]: nextState });
          }
        }
              const courseProgress = state && state.profile && state.profile.selection && state.profile.selection.learningCourseProgress && state.profile.selection.learningCourseProgress[subjectId];
        let branchRecord = courseProgress && courseProgress.branches && courseProgress.branches[branchId];
        if (!branchRecord && courseProgress && courseProgress.branches && typeof courseProgress.branches === "object" && subjectId === "ARB_G2_BAC" && branchId === "ARB_READING") {
          const siblingValues = Object.keys(courseProgress.branches).map((key) => courseProgress.branches[key]).filter((value) => value && typeof value === "object");
          const template = siblingValues.length ? siblingValues[0] : null;
          branchRecord = template ? Object.assign({}, template) : { lastCompletedLessonId: null, lessonStateModelVersion: 0 };
          delete branchRecord.lessonStates;
          courseProgress.branches[branchId] = branchRecord;
        }
        if (branchRecord && typeof branchRecord === "object" && nodeId && keyFor[nextState]) {
          const lessonStates = branchRecord.lessonStates && typeof branchRecord.lessonStates === "object" ? branchRecord.lessonStates : {};
          const previousEntry = lessonStates[nodeId] && typeof lessonStates[nodeId] === "object" ? lessonStates[nodeId] : {};
          lessonStates[nodeId] = Object.assign({}, previousEntry, {
            state: nextState,
            updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
            source: "student_self_report"
          });
          branchRecord.lessonStates = lessonStates;
        }
} catch (e) {}
      state.dirty = true;
      return { success: true };
    }
    case "plans.currentDaily":
      return state.currentDailyPlan;
    case "plans.list":
      return state.plansList;
    case "plans.generationProgress":
      return null;
    case "plans.ensureDaily": {
      if (state.currentDailyPlan) {
        state.currentDailyPlan = {
          ...state.currentDailyPlan,
          generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          needsRefresh: false
        };
      }
      state.dirty = true;
      return state.currentDailyPlan;
    }
    case "plans.approve": {
      if (state.currentDailyPlan?.plan) {
        state.currentDailyPlan.plan.status = "approved";
        state.currentDailyPlan.plan.approvedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
      state.dirty = true;
      return { success: true, plan: state.currentDailyPlan?.plan };
    }
    case "plans.delete":
    case "plans.deleteAll":
      return { success: true };
    case "ai.inbox":
      return state.aiInbox;
    case "ai.capabilities":
      return state.aiCapabilities;
    case "ai.activity":
      return state.aiActivity;
    case "ai.markInboxMessageRead": {
      if (state.aiInbox?.items) {
        state.aiInbox.items = state.aiInbox.items.map(
          (m) => m.id === input?.messageId ? { ...m, readAt: (/* @__PURE__ */ new Date()).toISOString(), isRead: true } : m
        );
        state.aiInbox.unreadCount = state.aiInbox.items.filter((m) => !m.readAt && !m.isRead).length;
      }
      state.dirty = true;
      return { success: true };
    }
    case "ai.respondToInboxMessage":
    case "ai.reconcileCurriculumTasks":
      return { success: true };
    case "ai.threads.list":
      return state.aiThreads || [];
    case "ai.threads.save": {
      const existing = (state.aiThreads || []).filter((t) => t.clientId !== input?.clientId && t.id !== input?.clientId);
      const saved = {
        id: input?.clientId || makeSid(),
        clientId: input?.clientId || makeSid(),
        title: input?.title || "\u0645\u062D\u0627\u062F\u062B\u0629 \u062F\u0631\u0627\u0633\u064A\u0629",
        messages: input?.messages || [],
        updatedAt: Date.now()
      };
      state.aiThreads = [saved, ...existing].slice(0, 30);
      state.dirty = true;
      return saved;
    }
    case "ai.threads.delete": {
      state.aiThreads = (state.aiThreads || []).filter((t) => t.clientId !== input?.clientId && t.id !== input?.clientId);
      state.dirty = true;
      return { success: true };
    }
    case "ai.chat": {
      const lastMsg = Array.isArray(input?.messages) ? input.messages[input.messages.length - 1]?.content : input?.message || "";
      const reply = buildOperationalReply(state, lastMsg);
      return { reply, content: reply, message: reply };
    }
    case "teacherClassFollowups.due":
      return state.followups || [];
    case "teacherClassFollowups.complete":
    case "teacherClassFollowups.snooze":
      return { success: true };
    case "teacherDirectory.list": {
      const sid = input?.subjectId || "ARB_G2_BAC";
      const raw = seed_snapshot_default.teacherDirectoryBySubject?.[sid];
      return raw ? esm_default.deserialize(raw) : [];
    }
    case "teacherDirectory.facts":
    case "teacherDirectory.discover":
      return [];
    case "teachers.recommendReviews":
      return { recommendations: [], matchedCount: 0 };
    case "teachers.acceptAlternativeReview":
    case "teachers.declineAlternativeReview":
      return { success: true };
    case "reminders.settings":
      return state.remindersSettings;
    case "reminders.notifications":
      return state.remindersNotifications || [];
    case "reminders.configure":
      state.remindersSettings = { ...state.remindersSettings, ...input || {} };
      state.dirty = true;
      return state.remindersSettings;
    case "reminders.markRead":
      return { success: true };
    case "notes.list":
      return state.notes || [];
    case "progress.list":
      return state.progressList;
    case "progress.summary":
      return state.progressSummary;
    default: {
      if (seed_snapshot_default.procedures[proc]) {
        return deserializeSnap(proc);
      }
      return null;
    }
  }
}
var worker_src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/system/time") {
      const payload = {
        ...seed_snapshot_default.systemTime || {},
        serverTime: (/* @__PURE__ */ new Date()).toISOString(),
        timeZone: "Africa/Cairo"
      };
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store"
        }
      });
    }
    if (url.pathname === "/api/assistant/stream" && request.method === "POST") {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      const sid = cookies[COOKIE_NAME];
      const state = await loadSession(sid, env);
      if (!state.loggedIn) {
        return new Response(JSON.stringify({ error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629." }), {
          status: 401,
          headers: { "content-type": "application/json; charset=utf-8" }
        });
      }
      let body = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }
      const msgs = Array.isArray(body?.messages) ? body.messages : [];
      const lastUser = [...msgs].reverse().find((m) => m?.role === "user")?.content || "";
      const fullReply = buildOperationalReply(state, lastUser);
      const chunks = fullReply.match(/.{1,18}(\s|$)|\S+/g) || [fullReply];
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          for (const token of chunks) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token })}

`));
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      });
      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform"
        }
      });
    }
    if (url.pathname.startsWith("/api/trpc/")) {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[COOKIE_NAME];
      let isNewSid = false;
      if (!sid) {
        sid = makeSid();
        isNewSid = true;
      }
      const state = await loadSession(sid, env);
      const procList = url.pathname.slice("/api/trpc/".length).split(",");
      const isBatch = url.searchParams.get("batch") === "1";
      let rawInputs = {};
      if (request.method === "GET") {
        const inputParam = url.searchParams.get("input");
        if (inputParam) {
          try {
            const parsed = JSON.parse(inputParam);
            rawInputs = isBatch ? parsed : { "0": parsed };
          } catch {
            rawInputs = {};
          }
        }
      } else {
        try {
          const bodyJson = await request.json();
          rawInputs = isBatch ? bodyJson : { "0": bodyJson };
        } catch {
          rawInputs = {};
        }
      }
      const results = [];
      let httpStatus = 200;
      for (let i = 0; i < procList.length; i++) {
        const proc = procList[i];
        const rawEntry = rawInputs[String(i)];
        let decodedInput = void 0;
        if (rawEntry !== void 0) {
          if (rawEntry && typeof rawEntry === "object" && ("json" in rawEntry || "meta" in rawEntry)) {
            decodedInput = esm_default.deserialize(rawEntry);
          } else {
            decodedInput = rawEntry;
          }
        }
        try {
          const out = handleProcedure(proc, decodedInput, state);
          results.push({
            result: {
              data: esm_default.serialize(out)
            }
          });
        } catch (err) {
          const code = err?.code || "INTERNAL_SERVER_ERROR";
          const status = code === "UNAUTHORIZED" ? 401 : code === "BAD_REQUEST" ? 400 : 500;
          if (!isBatch) httpStatus = status;
          results.push({
            error: esm_default.serialize({
              message: err?.message || "\u062D\u062F\u062B \u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639",
              code: code === "UNAUTHORIZED" ? -32001 : -32600,
              data: {
                code,
                httpStatus: status,
                path: proc
              }
            })
          });
        }
      }
      if (state.dirty || isNewSid) {
        state.dirty = false;
        await saveSession(sid, state, env);
      }
      const headers = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      });
      if (isNewSid || procList.includes("auth.login") || procList.includes("auth.register")) {
        headers.append(
          "set-cookie",
          `${COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`
        );
      }
      const responsePayload = isBatch ? results : results[0];
      return new Response(JSON.stringify(responsePayload), {
        status: httpStatus,
        headers
      });
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("StudyFlow Preview Edge Worker running", { status: 200 });
  }
};
export {
  worker_src_default as default
};
