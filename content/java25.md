---
title: "Java 25 notes: all 18 changes, explained simply"
description: "Every new feature in Java 25 (JDK 25 LTS) in one page: what changed, why it matters, short code examples and interview questions with answers."
translate: true
quiz_name: "Java 25 quiz"
---

<p class="lead">You commented <strong translate="no">JAVA25</strong>, so here are the notes. Java 25 has <strong>18 official features</strong> (called JEPs). They're all here, starting with the ones you'll use and get asked about most.</p>

**Java 25 in three lines**

- Released on **16 September 2025**.
- It's a **long-term support (LTS)** release. The LTS before it was Java 21, so many companies move straight from 21 to 25.
- Of the 18 features, 11 are final, 4 are previews, 1 is experimental, 1 is an incubator and 1 removes something old.

### All 18 at a glance

| # | Feature | JEP | Status |
|---|---|---|---|
| 1 | Compact source files and instance `main` | [512](https://openjdk.org/jeps/512) | Final |
| 2 | Module import declarations | [511](https://openjdk.org/jeps/511) | Final |
| 3 | Flexible constructor bodies | [513](https://openjdk.org/jeps/513) | Final |
| 4 | Scoped values | [506](https://openjdk.org/jeps/506) | Final |
| 5 | Key Derivation Function API | [510](https://openjdk.org/jeps/510) | Final |
| 6 | Compact object headers | [519](https://openjdk.org/jeps/519) | Final |
| 7 | Ahead-of-time command-line ergonomics | [514](https://openjdk.org/jeps/514) | Final |
| 8 | Ahead-of-time method profiling | [515](https://openjdk.org/jeps/515) | Final |
| 9 | Generational Shenandoah | [521](https://openjdk.org/jeps/521) | Final |
| 10 | JFR cooperative sampling | [518](https://openjdk.org/jeps/518) | Final |
| 11 | JFR method timing and tracing | [520](https://openjdk.org/jeps/520) | Final |
| 12 | 32-bit x86 port removed | [503](https://openjdk.org/jeps/503) | Removal |
| 13 | Primitive types in patterns, `instanceof` and `switch` | [507](https://openjdk.org/jeps/507) | Preview (3rd) |
| 14 | Structured concurrency | [505](https://openjdk.org/jeps/505) | Preview (5th) |
| 15 | Stable values | [502](https://openjdk.org/jeps/502) | Preview |
| 16 | PEM encodings of cryptographic objects | [470](https://openjdk.org/jeps/470) | Preview |
| 17 | JFR CPU-time profiling | [509](https://openjdk.org/jeps/509) | Experimental |
| 18 | Vector API | [508](https://openjdk.org/jeps/508) | Incubator (10th) |

**Final** means you can use it in real projects. **Preview** means it may still change, and you must switch it on with `--enable-preview`.

### The language: what you'll write differently

#### 1. Compact source files and instance `main` (from the reel)

This is now a complete Java program:

```java
// File: Hello.java
void main() {
    IO.println("Hello");
}
```

No `public class`, no `static`, no `String[] args`. Run it with `java Hello.java`.

**Is the class gone? No. It's hidden.** Compile the file and look inside:

```
$ javac Hello.java
$ javap Hello
Compiled from "Hello.java"
final class Hello {
  Hello();
  void main();
}
```

The compiler wrote a `final` class for you, named after the file. Because `main` isn't `static`, Java first **creates an object** of that class and then calls `main()` on it.

- `IO` is a new class in `java.lang`, so it needs no import. It has `print`, `println` and `readln`.
- A compact file imports everything in `java.base` for you, so `List`, `Map` and streams work without imports.
- Your code can't refer to the hidden class by name. When a program grows, write the class yourself as usual.

<div class="next-strip">
<p><strong>Try this next</strong></p>
<p><a class="btn primary" href="/oops/" data-goatcounter-click="strip-java25-oops">▶ Run Java in your browser</a> <a class="btn" href="#quiz" data-goatcounter-click="strip-java25-quiz">Take the 5-question quiz</a></p>
</div>

#### 2. Module import declarations

One line imports every public type a module exports:

```java
// File: Fruits.java
import module java.base;

public class Fruits {
    public static void main(String[] args) {
        List<String> names = Stream.of("mango", "apple", "banana")
                .sorted()
                .collect(Collectors.toList());
        System.out.println(names);
    }
}
```

This prints `[apple, banana, mango]`. `List`, `Stream` and `Collectors` come from different packages, and one import covers them all.

**Watch out:** if two modules have a class with the same name, such as `java.util.Date` and `java.sql.Date`, add a normal import for the one you want.

#### 3. Flexible constructor bodies

Before Java 25, `super(...)` had to be the very first statement. Now you can check the arguments first:

```java
// File: Student.java
class Person {
    final String name;
    Person(String name) { this.name = name; }
}

class Student extends Person {
    final int marks;

    Student(String name, int marks) {
        if (marks < 0 || marks > 100)
            throw new IllegalArgumentException("marks must be 0 to 100");
        this.marks = marks;      // set our own field
        super(name);             // then call the parent
    }

    public static void main(String[] args) {
        System.out.println(new Student("Asha", 93).marks);
        try {
            new Student("Ravi", 150);
        } catch (IllegalArgumentException e) {
            System.out.println("Refused: " + e.getMessage());
        }
    }
}
```

It prints `93`, then `Refused: marks must be 0 to 100`. The bad object is refused before the parent constructor runs.

**The rule:** before `super(...)` you can check arguments and assign your own fields, but you can't *use* the object yet, for example by calling one of its methods.

### The library: new tools

#### 4. Scoped values

A safe way to share a value with every method you call, without passing it as a parameter. For many uses it's a better choice than `ThreadLocal`:

```java
// File: Login.java
public class Login {
    static final ScopedValue<String> USER = ScopedValue.newInstance();

    public static void main(String[] args) {
        ScopedValue.where(USER, "Asha").run(() -> showPage());
        System.out.println("Outside: " + USER.isBound());
    }

    static void showPage() {
        System.out.println("Hello, " + USER.get());
    }
}
```

It prints `Hello, Asha`, then `Outside: false`.

| | `ThreadLocal` | `ScopedValue` |
|---|---|---|
| Can the called methods change it? | Yes, with `set` | No |
| When does it end? | When you call `remove`, or the thread ends | Automatically, when the block ends |
| With many virtual threads | Can use a lot of memory | Designed for it |

#### 5. Key Derivation Function API

A standard way to make strong encryption keys from a shared secret:

```java
// File: MakeKey.java
import javax.crypto.KDF;
import javax.crypto.SecretKey;
import javax.crypto.spec.HKDFParameterSpec;

public class MakeKey {
    public static void main(String[] args) throws Exception {
        byte[] secret = "shared secret".getBytes();
        byte[] salt = "some salt".getBytes();
        byte[] info = "y2hl demo".getBytes();

        KDF hkdf = KDF.getInstance("HKDF-SHA256");
        var spec = HKDFParameterSpec.ofExtract()
                .addIKM(secret).addSalt(salt).thenExpand(info, 32);
        SecretKey key = hkdf.deriveKey("AES", spec);
        System.out.println(key.getAlgorithm() + ", " + key.getEncoded().length * 8 + " bits");
    }
}
```

It prints `AES, 256 bits`. This example only shows the steps. In real code, never write a secret inside the program.

### The JVM: faster with little or no code change

#### 6. Compact object headers

Every Java object carries a hidden header. On 64-bit machines it can now shrink from 12 bytes (the usual size) to **8 bytes**. In one test reported by OpenJDK, a benchmark used **22% less heap** and **8% less CPU time**. It's off by default in Java 25, so you switch it on:

```
java -XX:+UseCompactObjectHeaders MyApp
```

#### 7. Ahead-of-time command-line ergonomics

An AOT cache helps an application start faster by reusing work from an earlier run. Creating one used to take two steps, and now it takes one:

```
java -XX:AOTCacheOutput=app.aot -cp app.jar com.example.App
java -XX:AOTCache=app.aot -cp app.jar com.example.App
```

The first line is a training run that creates the cache. The second is your normal run, using it.

#### 8. Ahead-of-time method profiling

The same cache now also remembers **which methods were busy**, so the JIT compiler can start on them straight away. In OpenJDK's small example, the program ran 19% faster. You don't change any code.

#### 9. Generational Shenandoah

Shenandoah is a garbage collector with very short pauses. Its generational mode, which handles young and old objects separately, is no longer experimental:

```
java -XX:+UseShenandoahGC -XX:ShenandoahGCMode=generational MyApp
```

Not every JDK includes Shenandoah, so check yours first.

#### 10. JFR cooperative sampling

JDK Flight Recorder (JFR) is Java's built-in performance recorder. It now reads each thread's stack only at safe points, which makes recording **more stable**.

#### 11. JFR method timing and tracing

Find out how often a method runs and how long it takes, without editing the code:

```
java "-XX:StartFlightRecording:method-timing=java.util.HashMap::resize,filename=app.jfr" MyApp
jfr view method-timing app.jfr
```

#### 12. 32-bit x86 port removed

Java 25 no longer supports 32-bit Intel and AMD systems. If your computer is 64-bit, nothing changes for you.

### Previews and experiments: learn them, but don't ship them yet

These can change in later versions.

#### 13. Primitive types in patterns, `instanceof` and `switch`

Patterns now work with `int`, `double`, `boolean` and the other primitive types:

```java
// File: Grade.java (preview)
public class Grade {
    static String grade(int marks) {
        return switch (marks) {
            case 100 -> "Perfect";
            case int m when m >= 40 -> "Pass with " + m;
            case int m -> "Try again: " + m;
        };
    }

    public static void main(String[] args) {
        System.out.println(grade(100));
        System.out.println(grade(72));
        System.out.println(grade(35));
        int big = 300;
        System.out.println(big instanceof byte);   // does 300 fit in a byte?
    }
}
```

It prints `Perfect`, `Pass with 72`, `Try again: 35` and `false`.

#### 14. Structured concurrency

Run several tasks together and treat them as one unit. If one fails, the others are cancelled:

```java
// File: Dashboard.java (preview)
import java.util.concurrent.StructuredTaskScope;

public class Dashboard {
    public static void main(String[] args) throws Exception {
        try (var scope = StructuredTaskScope.open()) {
            var name = scope.fork(() -> "Asha");
            var marks = scope.fork(() -> 93);
            scope.join();                       // wait for both
            System.out.println(name.get() + " scored " + marks.get());
        }
    }
}
```

It prints `Asha scored 93`.

#### 15. Stable values

A value that is set **at most once**, only when it's first needed. After that, the JVM can treat it as a constant, like a `final` field:

```
private final StableValue<Logger> logger = StableValue.of();

Logger getLogger() {
    return logger.orElseSet(() -> Logger.create(OrderController.class));
}
```

This one has already changed: Java 26 reworked it and renamed it **lazy constants**. That's exactly why previews don't belong in real projects.

#### 16. PEM encodings of cryptographic objects

PEM is the text format that starts with a line like `-----BEGIN PUBLIC KEY-----`. Java can now read and write it directly:

```java
// File: PemDemo.java (preview)
import java.security.KeyPairGenerator;
import java.security.PEMEncoder;

public class PemDemo {
    public static void main(String[] args) throws Exception {
        var pair = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        System.out.println(PEMEncoder.of().encodeToString(pair.getPublic()));
    }
}
```

#### 17. JFR CPU-time profiling (experimental, Linux only)

JFR can measure the actual **CPU time** used, not only the time that passed:

```
java -XX:StartFlightRecording=jdk.CPUTimeSample#enabled=true,filename=profile.jfr MyApp
```

#### 18. Vector API (incubator)

Lets one CPU instruction work on many numbers at once, which helps with AI, graphics and scientific code. It has been an incubator since Java 16, so it's still being developed.

### Moving from Java 21? You also get these

These arrived in Java 22, 23 and 24, so they'll be new to you if you go straight from 21 to 25:

| Feature | Arrived in | In one line |
|---|---|---|
| Unnamed variables `_` | 22 | Write `_` for a variable you don't use |
| Foreign Function & Memory API | 22 | Call C libraries without JNI |
| Run programs with several source files | 22 | `java Main.java` also finds your other files |
| Markdown in documentation comments | 23 | Write docs with `///` and Markdown |
| Stream gatherers | 24 | Create your own middle steps in a stream |
| Virtual threads without pinning | 24 | Waiting inside `synchronized` no longer ties up a real thread |
| Quantum-resistant cryptography | 24 | ML-KEM and ML-DSA |
| Security Manager disabled | 24 | It can no longer be switched on |

<!-- quiz -->

### Interview questions

**Q1. Does Java 25 still need a class?**

<details markdown="1"><summary>Show answer</summary>

Yes. In a compact source file you don't *write* the class, but the compiler creates a `final` class named after the file. You can prove it with `javap`. The class is hidden, not gone.
</details>

**Q2. If `main` isn't `static`, who calls it?**

<details markdown="1"><summary>Show answer</summary>

The Java launcher. It creates an object using the constructor that takes no arguments, then calls `main()` on that object.
</details>

**Q3. Is Java 25 an LTS release? What was the previous one?**

<details markdown="1"><summary>Show answer</summary>

Yes, from most vendors. The previous LTS was Java 21, released in September 2023.
</details>

**Q4. What can you do before `super(...)` in Java 25, and what can't you do?**

<details markdown="1"><summary>Show answer</summary>

You can check arguments, do calculations and assign your own class's fields. You can't use the object under construction, for example by calling its methods or reading its fields.
</details>

**Q5. Why use `ScopedValue` instead of `ThreadLocal`?**

<details markdown="1"><summary>Show answer</summary>

The methods that read a scoped value can't change it, it ends automatically when the block ends, and it works well with very large numbers of virtual threads. With `ThreadLocal` you must remember to call `remove`.
</details>

**Q6. What's the difference between a final, a preview and an incubator feature?**

<details markdown="1"><summary>Show answer</summary>

**Final:** permanent and ready for real projects. **Preview:** complete, but it may still change, and it needs `--enable-preview`. **Incubator:** an early API in a separate `jdk.incubator` module, which may change a lot or be dropped.
</details>

**Q7. How can Java 25 make a program use less memory without changing its code?**

<details markdown="1"><summary>Show answer</summary>

Turn on compact object headers with `-XX:+UseCompactObjectHeaders`. Each object's header shrinks to 8 bytes, which matters most when a program has millions of small objects.
</details>

**Q8. Does `import module java.base;` make the program slower when it runs?**

<details markdown="1"><summary>Show answer</summary>

No. Imports only help the compiler find names. The compiled class file refers only to the classes you actually used.
</details>

### Check your version

```
java -version
```

For these features it should say 25 or higher. The official list, with every detail, is at [openjdk.org/projects/jdk/25](https://openjdk.org/projects/jdk/25/). Java 25 also has many smaller fixes that aren't on this page.

---

<!-- next -->

More notes: [Java OOP, 4 pillars with one payment app](/oops/). For more Java interview questions, follow [@y2hl.orbit on Instagram](https://www.instagram.com/y2hl.orbit/).
