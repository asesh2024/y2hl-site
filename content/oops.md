---
title: "Java OOP notes: 4 pillars with one payment app"
description: "Encapsulation, inheritance, polymorphism and abstraction in Java, explained with one small payment app: simple code, real output, common mistakes, 12 interview questions and a quiz."
translate: true
---

<p class="lead">You commented <strong translate="no">OOPS</strong>, so here are the notes. One small payment app, four pillars, and the questions interviewers ask about them. Press <strong>Run</strong> under any program to try it here, with nothing to install.</p>

**Prefer to watch?** The 10-minute video is here: [Java OOP Interview: 4 Pillars](https://youtu.be/WIK-AeVdM9E) (in Hinglish).

### All 4 pillars at a glance

| Pillar | In one line | In our app | Java words |
|---|---|---|---|
| [Encapsulation](#encapsulation) | Protect the data | Nobody can change `balance` directly | `private`, methods |
| [Inheritance](#inheritance) | Reuse the parent's code | `receipt()` is written only once | `extends` |
| [Polymorphism](#polymorphism) | Same call, different work | One `pay()` checks a PIN or an OTP | `@Override` |
| [Abstraction](#abstraction) | Show what, hide how | You see a Pay button, not the bank's server | `abstract`, `interface` |

**Say it out loud:** *Protect it. Reuse it. Same call, many forms. Hide the details.*

### First, class and object

Suppose your app has one user, Riya. You need a variable for her name and another for her balance. With a thousand users, that's two thousand loose variables. Which balance belongs to whom?

OOP keeps things that belong together in one place: the **data**, and the **methods** that work on it.

- A **class** is the design, like the plan of a house.
- An **object** is the real thing made from that plan, like the house itself.

```java
// File: Users.java
class User {
    String name;
    int balance;

    User(String name, int balance) {
        this.name = name;
        this.balance = balance;
    }
}

public class Users {
    public static void main(String[] args) {
        User riya = new User("Riya", 1000);
        User aman = new User("Aman", 2500);
        System.out.println(riya.name + " has " + riya.balance);
        System.out.println(aman.name + " has " + aman.balance);
    }
}
```

It prints `Riya has 1000`, then `Aman has 2500`. One class, two objects, and each object has its own data.

<div class="next-strip">
<p><strong>Interview coming up?</strong></p>
<p><a class="btn primary" href="/java25/#quiz" data-goatcounter-click="strip-oops-quiz">Take the Java 25 quiz</a> <a class="btn" href="/java25/" data-goatcounter-click="strip-oops-java25">What's new in Java 25?</a></p>
</div>

<h3 id="encapsulation">Pillar 1: Encapsulation</h3>

**The problem.** This one line is the mistake from the video:

```java
// File: Bug.java
class Wallet {
    public int balance = 1000;      // the mistake
}

public class Bug {
    public static void main(String[] args) {
        Wallet riya = new Wallet();
        riya.balance = -500;        // anyone can do this
        System.out.println("Balance: " + riya.balance);
    }
}
```

It prints `Balance: -500`. Java doesn't stop you, because `public` means any code can change the value.

**The fix.** Make the balance `private`, and let it change only through a method that checks first:

```java
// File: Safe.java
class Wallet {
    private int balance = 1000;

    void pay(int amount) {
        if (amount <= 0 || amount > balance) {
            System.out.println("Payment rejected");
            return;
        }
        balance = balance - amount;
        System.out.println("Paid " + amount);
    }

    int getBalance() { return balance; }
}

public class Safe {
    public static void main(String[] args) {
        Wallet riya = new Wallet();
        riya.pay(1500);
        riya.pay(300);
        System.out.println("Balance: " + riya.getBalance());
    }
}
```

```
Payment rejected
Paid 300
Balance: 700
```

If you now write `riya.balance = -500;` in `main`, the program doesn't compile:

```
error: balance has private access in Wallet
```

**Think of an ATM.** The money is inside, but you don't open the vault. You ask the machine, and it checks first.

**Common mistake:** writing a getter and a setter for every field. A `setBalance()` with no check is almost as bad as a `public` balance. Add a setter only when outside code really should change that value.

<h3 id="inheritance">Pillar 2: Inheritance</h3>

**The problem.** The app now takes UPI and card payments, and both must print a receipt. If you copy the receipt code into both classes, every change has to be made twice. With ten payment types, it's ten times. Miss one, and you have a bug.

**The fix.** Write it once in a parent class. Each child gets it by writing `extends`:

```java
// File: Receipts.java
class Payment {
    void receipt(int amount) {
        System.out.println("Receipt: Rs " + amount);
    }
}

class UpiPayment extends Payment { }
class CardPayment extends Payment { }

public class Receipts {
    public static void main(String[] args) {
        new UpiPayment().receipt(200);
        new CardPayment().receipt(500);
    }
}
```

It prints `Receipt: Rs 200`, then `Receipt: Rs 500`. Both child classes are empty, yet both can print a receipt.

**The "is a" test.** Use inheritance only when the sentence is true:

- A UPI payment **is a** payment. Yes, so `extends` fits.
- A wallet **is a** payment. No. A wallet can *have* payments, so keep them as a field instead.

**Types of inheritance**

| Type | Meaning | With Java classes? |
|---|---|---|
| Single | One parent, one child | Yes |
| Multilevel | Grandparent, parent, child | Yes |
| Hierarchical | One parent, many children | Yes |
| Multiple | One child, many parents | No, only with interfaces |
| Hybrid | A mix of the above | Only if the multiple part uses interfaces |

<h3 id="polymorphism">Pillar 3: Polymorphism</h3>

A long name for a small idea: **the same method call does different work**. In a shop you just say "pay". The UPI user enters a PIN, and the card user enters an OTP.

```java
// File: PayApp.java
abstract class Payment {
    abstract void pay(int amount);

    void receipt(int amount) {
        System.out.println("Receipt: Rs " + amount);
    }
}

class UpiPayment extends Payment {
    @Override
    void pay(int amount) {
        System.out.println("UPI PIN checked");
    }
}

class CardPayment extends Payment {
    @Override
    void pay(int amount) {
        System.out.println("Card OTP checked");
    }
}

public class PayApp {
    static void checkout(Payment p, int amount) {
        p.pay(amount);
        p.receipt(amount);
    }

    public static void main(String[] args) {
        checkout(new UpiPayment(), 200);
        checkout(new CardPayment(), 500);
    }
}
```

```
UPI PIN checked
Receipt: Rs 200
Card OTP checked
Receipt: Rs 500
```

Look at `checkout`. It only knows that *some* `Payment` has arrived. It doesn't know which one, and the right `pay()` still runs.

**Why it matters:** to add net banking, you write one new class. You don't touch `checkout` at all.

**The two types**

| | Overriding | Overloading |
|---|---|---|
| Also called | Runtime polymorphism | Compile-time polymorphism |
| Where | Parent and child class | Usually the same class |
| Parameters | The same | Different |
| Who decides which method runs | The JVM, from the actual object | The compiler, from the arguments |

Overloading looks like this:

```java
// File: Extra.java
public class Extra {
    static int add(int a, int b) { return a + b; }
    static int add(int a, int b, int c) { return a + b + c; }

    public static void main(String[] args) {
        System.out.println(add(2, 3));
        System.out.println(add(2, 3, 4));
    }
}
```

It prints `5`, then `9`.

<h3 id="abstraction">Pillar 4: Abstraction</h3>

When you send money by UPI, you see one Pay button. Behind it are the bank's server, security checks and the network. You don't need to know any of that. **Show what's needed, and hide the details.**

You've already used it above. `Payment` is an `abstract` class, and its `pay()` has a name but no code:

```
abstract void pay(int amount);
```

It says that every payment must know how to pay. *How* is left to each child class. Two things follow, and the compiler enforces both:

- You can't create a plain `Payment`. Writing `new Payment()` gives `Payment is abstract; cannot be instantiated`.
- A child class that forgets to write `pay()` doesn't compile, unless it's `abstract` too.

#### Abstract class or interface?

An interface is a promise: "I can do this". A class can keep many promises:

```java
// File: Promises.java
interface Refundable {
    void refund(int amount);
}

interface Trackable {
    void track();
}

class CardPayment implements Refundable, Trackable {
    public void refund(int amount) {
        System.out.println("Refunded Rs " + amount);
    }

    public void track() {
        System.out.println("Payment: completed");
    }
}

public class Promises {
    public static void main(String[] args) {
        CardPayment card = new CardPayment();
        card.refund(500);
        card.track();
    }
}
```

It prints `Refunded Rs 500`, then `Payment: completed`.

| | Abstract class | Interface |
|---|---|---|
| Use it for | Closely related classes that share code | A skill that unrelated classes can have |
| Normal fields | Yes | No, only constants (`public static final`) |
| Constructor | Yes | No |
| Methods with code | Yes | Yes, with `default`, `static` or `private` |
| How many can one class take? | One, with `extends` | Many, with `implements` |

### Encapsulation or abstraction?

This is the pair that confuses people most:

- **Encapsulation protects the data.** The balance was `private`, so nobody could spoil it.
- **Abstraction hides the complexity.** You saw a Pay button, not the bank's server.

### Interview questions

Try to answer each one aloud before you open it.

**Q1. What are the four pillars of OOP?**

<details markdown="1"><summary>Show answer</summary>

Encapsulation, inheritance, polymorphism and abstraction. Then give an example straight away: "In a payment app, the balance is private, the receipt code sits in the parent class, one `pay()` call works for UPI and card, and `Payment` itself is abstract." An example shows you understand it, not only that you memorised it.
</details>

**Q2. A class has `public int balance;`. Which pillar is broken, and how do you fix it?**

<details markdown="1"><summary>Show answer</summary>

Encapsulation. Any code can set a wrong value. Make the field `private`, and change it only through a method that checks the amount first.
</details>

**Q3. Does making fields private and adding getters and setters always mean good encapsulation?**

<details markdown="1"><summary>Show answer</summary>

No. If a setter accepts any value, the data is still unprotected. Good encapsulation means the class keeps its own data correct. Often that means a method such as `pay()` and no setter at all.
</details>

**Q4. Why can't a Java class extend two classes?**

<details markdown="1"><summary>Show answer</summary>

To avoid the **diamond problem**. Suppose A and B both extend Base, and each overrides `show()`. If C could extend both A and B, which `show()` would C get? Java avoids the question by allowing only one parent class.
</details>

**Q5. A class can implement many interfaces. What if two of them have the same `default` method?**

<details markdown="1"><summary>Show answer</summary>

The code doesn't compile until your class overrides that method and settles it. Inside, you can choose one with `FirstInterface.super.show()`.
</details>

**Q6. What's the difference between overloading and overriding?**

<details markdown="1"><summary>Show answer</summary>

**Overloading:** same name, different parameters, and the compiler chooses. **Overriding:** a child class rewrites a parent's method with the same parameters, and the JVM chooses at run time from the actual object.
</details>

**Q7. Can you overload a method by changing only its return type?**

<details markdown="1"><summary>Show answer</summary>

No. `int add(int a, int b)` and `double add(int a, int b)` in one class don't compile, because the parameters are the same.
</details>

**Q8. Can you override a `static`, `private` or `final` method?**

<details markdown="1"><summary>Show answer</summary>

No, for three different reasons. A `static` method belongs to the class, so a child's version only *hides* it. A `private` method isn't visible to the child, so writing the same name makes a new method. A `final` method can't be overridden at all, and trying gives a compile error.
</details>

**Q9. Why write `@Override`? The program runs without it.**

<details markdown="1"><summary>Show answer</summary>

It asks the compiler to check you. If you write `payy()` by mistake, or use different parameters, you get an error instead of a silent bug where the parent's method runs.
</details>

**Q10. An abstract class can't be instantiated. So why can it have a constructor?**

<details markdown="1"><summary>Show answer</summary>

To set up its own fields. When you create a child object, the parent's constructor runs first, through `super(...)`.
</details>

**Q11. When would you choose an interface over an abstract class?**

<details markdown="1"><summary>Show answer</summary>

Choose an interface when unrelated classes share a skill, such as `Comparable`, or when a class needs more than one. Choose an abstract class when closely related classes share fields and code.
</details>

**Q12. What's the difference between encapsulation and abstraction?**

<details markdown="1"><summary>Show answer</summary>

Encapsulation protects data by controlling who can change it. Abstraction hides complexity by showing only what the user needs. In the app, the private balance is encapsulation, and the Pay button is abstraction.
</details>

### Quick quiz: which pillar?

**1. The balance is public.** Which pillar is broken?

<details markdown="1"><summary>Show answer</summary>

Encapsulation.
</details>

**2. The same receipt code is copied into five classes.** What should you use?

<details markdown="1"><summary>Show answer</summary>

Inheritance.
</details>

**3. `checkout` doesn't know if it's UPI or card, and the right `pay()` still runs.** What is this?

<details markdown="1"><summary>Show answer</summary>

Polymorphism.
</details>

**4. The user sees only a Pay button, not the server.** What is this?

<details markdown="1"><summary>Show answer</summary>

Abstraction.
</details>

### Now try it yourself

Copy `PayApp.java` and add a `NetBankingPayment` class that prints `Bank password checked`. Then add one line to `main` to use it. If you had to change `checkout`, look at the polymorphism section again.

<details markdown="1"><summary>Show one solution</summary>

```
class NetBankingPayment extends Payment {
    @Override
    void pay(int amount) {
        System.out.println("Bank password checked");
    }
}

// in main:
checkout(new NetBankingPayment(), 900);
```

`checkout` stays exactly as it was. That's polymorphism working for you.
</details>

*These examples use `int` rupees to stay simple. Real payment software stores money in paise as a `long`, or uses `BigDecimal`, so that no paisa is lost.*

---

<!-- next -->

More notes: [Java 25, all 18 changes](/java25/). For more Java interview questions, follow [@y2hl.orbit on Instagram](https://www.instagram.com/y2hl.orbit/).
